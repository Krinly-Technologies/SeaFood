"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { requireAdmin } from "@/lib/auth/dal";
import { canonicalUrl } from "@/lib/seo";
import { notifyIndexNow } from "@/lib/services/indexnow";
import { createClient } from "@/lib/supabase/server";
import { toFormState, type FormState } from "@/lib/validation/common";
import {
  adjustStockSchema,
  offlineSaleSchema,
  receiveStockSchema,
  togglePublishSchema,
  wastageSchema,
} from "@/lib/validation/inventory";
import { databaseErrorToFormState, formObject } from "./helpers";

// All of these go through Postgres functions rather than table writes. The
// functions hold the row locks, update the ledger and the batches, and enforce
// the "never negative, never oversold" rules in one transaction.

function revalidateInventory() {
  revalidatePath("/admin/inventory");
  revalidatePath("/admin");
}

/**
 * Notifies IndexNow for every published/unpublished product's URL plus the
 * sitemap, after a daily-catch publish toggle — a bulk "today's catch is
 * live/sold out" run is exactly the "relevant bulk catalogue change" the
 * IndexNow automation needs to cover, not just a single product edit.
 *
 * The slug lookup is awaited (it's one cheap, already-connected query), but
 * the actual network call to IndexNow is handed to after() rather than fired
 * with a bare `void` — on a serverless platform (Vercel) the function can be
 * frozen the instant the response is sent, before an un-awaited promise gets
 * a chance to run at all. after() is Next's own API for background work that
 * must run after the response, exactly this case. It must never block or
 * fail the admin's publish action either way, which after() also guarantees.
 */
async function notifyIndexNowForProducts(productIds: string[]) {
  if (productIds.length === 0) return;
  const supabase = await createClient();
  const { data } = await supabase.from("products").select("slug").in("id", productIds);
  const urls = (data ?? []).map((p) => canonicalUrl(`/shop/${p.slug}`));
  after(() => notifyIndexNow([...urls, canonicalUrl("/sitemap.xml")]));
}

export async function receiveStock(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = receiveStockSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const input = parsed.data;
  const supabase = await createClient();

  const { error } = await supabase.rpc("receive_inventory", {
    p_product_id: input.product_id,
    p_received_qty_g: input.received_qty_g,
    p_procurement_cost_paise_per_kg: input.procurement_cost_paise_per_kg ?? undefined,
    p_source_name: input.source_name ?? undefined,
    p_source_contact: input.source_contact ?? undefined,
    p_business_date: input.business_date
      ? input.business_date.toISOString().slice(0, 10)
      : undefined,
    p_notes: input.notes ?? undefined,
  });

  if (error) return databaseErrorToFormState(error, "receiveStock");

  revalidateInventory();
  return { ok: true, message: "Stock received." };
}

export async function recordOfflineSale(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const parsed = offlineSaleSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const supabase = await createClient();

  // Shared inventory: a counter sale reduces what the website can sell.
  const { error } = await supabase.rpc("record_offline_sale", {
    p_product_id: parsed.data.product_id,
    p_qty_g: parsed.data.qty_g,
    p_note: parsed.data.note ?? undefined,
  });

  if (error) return databaseErrorToFormState(error, "recordOfflineSale");

  revalidateInventory();
  return { ok: true, message: "Counter sale recorded." };
}

export async function recordWastage(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = wastageSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase.rpc("record_wastage", {
    p_product_id: parsed.data.product_id,
    p_qty_g: parsed.data.qty_g,
    p_reason: parsed.data.reason,
  });

  if (error) return databaseErrorToFormState(error, "recordWastage");

  revalidateInventory();
  return { ok: true, message: "Wastage recorded." };
}

export async function adjustStock(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = adjustStockSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase.rpc("adjust_stock", {
    p_product_id: parsed.data.product_id,
    p_delta_g: parsed.data.delta_g,
    p_reason: parsed.data.reason,
  });

  if (error) return databaseErrorToFormState(error, "adjustStock");

  revalidateInventory();
  return { ok: true, message: "Stock corrected." };
}

/**
 * Publishes or unpublishes a product for sale.
 *
 * publish_daily_catch refuses to publish anything with no available stock, so a
 * customer is never shown an item they cannot actually buy.
 */
export async function togglePublish(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = togglePublishSchema.safeParse({
    product_id: formData.get("product_id"),
    available: formData.get("available") === "true",
  });

  if (!parsed.success) return toFormState(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase.rpc("publish_daily_catch", {
    p_product_ids: [parsed.data.product_id],
    p_available: parsed.data.available,
  });

  if (error) return databaseErrorToFormState(error, "togglePublish");

  revalidateInventory();
  revalidatePath("/admin/catalogue");
  // Awaited only up to the cheap slug lookup; the actual network notify is
  // deferred to after() inside the helper — see its comment.
  await notifyIndexNowForProducts([parsed.data.product_id]);

  return {
    ok: true,
    message: parsed.data.available ? "Published to the storefront." : "Removed from sale.",
  };
}

/** Publishes several products at once — the morning "today's catch" action. */
export async function publishSelected(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const ids = formData.getAll("product_ids[]").filter((v): v is string => typeof v === "string");

  if (ids.length === 0) {
    return { ok: false, message: "Select at least one product first." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("publish_daily_catch", {
    p_product_ids: ids,
    p_available: formData.get("available") !== "false",
  });

  if (error) return databaseErrorToFormState(error, "publishSelected");

  revalidateInventory();
  revalidatePath("/admin/catalogue");
  await notifyIndexNowForProducts(ids);

  return { ok: true, message: `Updated ${ids.length} product${ids.length === 1 ? "" : "s"}.` };
}
