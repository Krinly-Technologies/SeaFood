"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { toFormState, type FormState } from "@/lib/validation/common";
import {
  categoryInputSchema,
  comboItemInputSchema,
  cuttingOptionInputSchema,
  productCuttingOptionSchema,
  productInputSchema,
  variantInputSchema,
} from "@/lib/validation/catalogue";
import { databaseErrorToFormState, formObject } from "./helpers";

// Every action re-checks the role server-side. RLS would refuse the write anyway;
// this produces a clear redirect instead of a confusing permission error.

export async function saveCategory(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = categoryInputSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const { id, ...values } = parsed.data;
  const supabase = await createClient();

  const { error } = id
    ? await supabase.from("categories").update(values).eq("id", id)
    : await supabase.from("categories").insert(values);

  if (error) return databaseErrorToFormState(error, "saveCategory");

  revalidatePath("/admin/catalogue");
  return { ok: true, message: id ? "Category updated." : "Category created." };
}

export async function saveProduct(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = productInputSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const { id, ...values } = parsed.data;
  const supabase = await createClient();

  const { error } = id
    ? await supabase.from("products").update(values).eq("id", id)
    : await supabase.from("products").insert(values);

  if (error) return databaseErrorToFormState(error, "saveProduct");

  revalidatePath("/admin/catalogue");
  revalidatePath("/admin/inventory");
  if (id) revalidatePath(`/admin/catalogue/${id}`);

  return { ok: true, message: id ? "Product updated." : "Product created." };
}

export async function saveVariant(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = variantInputSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const { id, product_id, ...values } = parsed.data;
  const supabase = await createClient();

  const { error } = id
    ? await supabase.from("product_variants").update(values).eq("id", id)
    : await supabase.from("product_variants").insert({ product_id, ...values });

  if (error) return databaseErrorToFormState(error, "saveVariant");

  revalidatePath(`/admin/catalogue/${product_id}`);
  revalidatePath("/admin/catalogue");

  return { ok: true, message: id ? "Pack updated." : "Pack added." };
}

/**
 * Deactivates a pack rather than deleting it.
 *
 * Order items reference variants with ON DELETE RESTRICT, so a pack that has ever
 * been sold cannot be removed — and should not be, since past orders must keep
 * resolving. Deactivating hides it from customers and keeps history intact.
 */
export async function deactivateVariant(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const id = formData.get("id");
  const productId = formData.get("product_id");

  if (typeof id !== "string" || typeof productId !== "string") {
    return { ok: false, message: "Missing the pack to deactivate." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("product_variants")
    .update({ is_active: false })
    .eq("id", id);

  if (error) return databaseErrorToFormState(error, "deactivateVariant");

  revalidatePath(`/admin/catalogue/${productId}`);
  return { ok: true, message: "Pack deactivated." };
}

export async function saveCuttingOption(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const parsed = cuttingOptionInputSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const { id, ...values } = parsed.data;
  const supabase = await createClient();

  const { error } = id
    ? await supabase.from("cutting_options").update(values).eq("id", id)
    : await supabase.from("cutting_options").insert(values);

  if (error) return databaseErrorToFormState(error, "saveCuttingOption");

  revalidatePath("/admin/catalogue");
  return { ok: true, message: id ? "Cutting option updated." : "Cutting option created." };
}

/**
 * Makes one cut available on one product, or updates its charge/yield.
 *
 * This table is what the order_items composite foreign key points at, so adding a
 * row here is exactly what makes that cut orderable — and removing it is what
 * makes the database reject it.
 */
export async function saveProductCuttingOption(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const parsed = productCuttingOptionSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const { product_id, cutting_option_id, is_default, ...values } = parsed.data;
  const supabase = await createClient();

  // Only one default per product (enforced by a partial unique index), so clear
  // the previous one first.
  if (is_default) {
    const { error: clearError } = await supabase
      .from("product_cutting_options")
      .update({ is_default: false })
      .eq("product_id", product_id)
      .eq("is_default", true);

    if (clearError) return databaseErrorToFormState(clearError, "clearDefaultCut");
  }

  const { error } = await supabase
    .from("product_cutting_options")
    .upsert(
      { product_id, cutting_option_id, is_default, ...values },
      { onConflict: "product_id,cutting_option_id" },
    );

  if (error) return databaseErrorToFormState(error, "saveProductCuttingOption");

  revalidatePath(`/admin/catalogue/${product_id}`);
  return { ok: true, message: "Cutting option saved." };
}

export async function setPrimaryImage(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const imageId = formData.get("image_id");
  const productId = formData.get("product_id");

  if (typeof imageId !== "string" || typeof productId !== "string") {
    return { ok: false, message: "Missing the photo." };
  }

  const supabase = await createClient();

  // A partial unique index allows only one primary per product, so clear first.
  const { error: clearError } = await supabase
    .from("product_images")
    .update({ is_primary: false })
    .eq("product_id", productId)
    .eq("is_primary", true);

  if (clearError) return databaseErrorToFormState(clearError, "clearPrimaryImage");

  const { error } = await supabase
    .from("product_images")
    .update({ is_primary: true })
    .eq("id", imageId);

  if (error) return databaseErrorToFormState(error, "setPrimaryImage");

  revalidatePath(`/admin/catalogue/${productId}`);
  return { ok: true, message: "Main photo updated." };
}

export async function deleteProductImage(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const imageId = formData.get("image_id");
  const productId = formData.get("product_id");
  const storagePath = formData.get("storage_path");

  if (
    typeof imageId !== "string" ||
    typeof productId !== "string" ||
    typeof storagePath !== "string"
  ) {
    return { ok: false, message: "Missing the photo." };
  }

  const supabase = await createClient();

  const { error } = await supabase.from("product_images").delete().eq("id", imageId);
  if (error) return databaseErrorToFormState(error, "deleteProductImage");

  // Row first, then the object: a failed storage delete leaves an unreferenced
  // file, which is recoverable. The reverse would leave a broken image on the site.
  const { error: storageError } = await supabase.storage
    .from("product-images")
    .remove([storagePath]);

  if (storageError) {
    console.error("[deleteProductImage] orphaned object", storagePath, storageError);
  }

  revalidatePath(`/admin/catalogue/${productId}`);
  return { ok: true, message: "Photo removed." };
}

export async function removeProductCuttingOption(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const productId = formData.get("product_id");
  const cuttingOptionId = formData.get("cutting_option_id");

  if (typeof productId !== "string" || typeof cuttingOptionId !== "string") {
    return { ok: false, message: "Missing the cutting option to remove." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("product_cutting_options")
    .delete()
    .eq("product_id", productId)
    .eq("cutting_option_id", cuttingOptionId);

  if (error) {
    // ON DELETE RESTRICT from order_items: a cut that has been ordered stays.
    return databaseErrorToFormState(error, "removeProductCuttingOption");
  }

  revalidatePath(`/admin/catalogue/${productId}`);
  return { ok: true, message: "Cutting option removed." };
}

/**
 * Keeps a combo's own variant(s) pack_weight_g equal to the sum of its
 * combo_items — the invariant reserve_checkout's defensive check in
 * 20261206000300_functions_combos.sql relies on (and that
 * order_items_consumed_consistent ultimately enforces). Called after every
 * combo_items change so the admin never has to compute it by hand.
 */
async function syncComboPackWeight(comboProductId: string) {
  const supabase = await createClient();

  const { data: items, error: itemsError } = await supabase
    .from("combo_items")
    .select("component_pack_weight_g")
    .eq("combo_product_id", comboProductId);

  if (itemsError) return;

  const totalG = (items ?? []).reduce((sum, i) => sum + i.component_pack_weight_g, 0);

  await supabase
    .from("product_variants")
    .update({ pack_weight_g: Math.max(totalG, 1) })
    .eq("product_id", comboProductId);
}

export async function saveComboItem(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = comboItemInputSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const { combo_product_id, ...values } = parsed.data;
  const supabase = await createClient();

  const { error } = await supabase
    .from("combo_items")
    .upsert(
      { combo_product_id, ...values },
      { onConflict: "combo_product_id,component_product_id" },
    );

  if (error) return databaseErrorToFormState(error, "saveComboItem");

  await syncComboPackWeight(combo_product_id);

  revalidatePath(`/admin/catalogue/${combo_product_id}`);
  return { ok: true, message: "Component added." };
}

export async function removeComboItem(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const comboProductId = formData.get("combo_product_id");
  const componentProductId = formData.get("component_product_id");

  if (typeof comboProductId !== "string" || typeof componentProductId !== "string") {
    return { ok: false, message: "Missing the component to remove." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("combo_items")
    .delete()
    .eq("combo_product_id", comboProductId)
    .eq("component_product_id", componentProductId);

  if (error) return databaseErrorToFormState(error, "removeComboItem");

  await syncComboPackWeight(comboProductId);

  revalidatePath(`/admin/catalogue/${comboProductId}`);
  return { ok: true, message: "Component removed." };
}
