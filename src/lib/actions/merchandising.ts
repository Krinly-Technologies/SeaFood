"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { toFormState, type FormState } from "@/lib/validation/common";
import {
  bannerInputSchema,
  categoryImageInputSchema,
  collectionInputSchema,
  collectionProductInputSchema,
} from "@/lib/validation/merchandising";
import { databaseErrorToFormState, formObject } from "./helpers";

// Every action re-checks the role server-side. RLS would refuse the write anyway;
// this produces a clear redirect instead of a confusing permission error.

export async function saveBanner(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = bannerInputSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const { id, ...values } = parsed.data;
  const supabase = await createClient();

  const { error } = id
    ? await supabase.from("banners").update(values).eq("id", id)
    : await supabase.from("banners").insert(values);

  if (error) return databaseErrorToFormState(error, "saveBanner");

  revalidatePath("/admin/storefront");
  revalidatePath("/");
  revalidatePath("/shop");
  return { ok: true, message: id ? "Banner updated." : "Banner created." };
}

export async function deleteBanner(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const id = formData.get("id");
  if (typeof id !== "string") return { ok: false, message: "Missing the banner to delete." };

  const supabase = await createClient();
  const { error } = await supabase.from("banners").delete().eq("id", id);
  if (error) return databaseErrorToFormState(error, "deleteBanner");

  revalidatePath("/admin/storefront");
  revalidatePath("/");
  revalidatePath("/shop");
  return { ok: true, message: "Banner removed." };
}

export async function saveCollection(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = collectionInputSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const { id, ...values } = parsed.data;
  const supabase = await createClient();

  const { error } = id
    ? await supabase.from("collections").update(values).eq("id", id)
    : await supabase.from("collections").insert(values);

  if (error) return databaseErrorToFormState(error, "saveCollection");

  revalidatePath("/admin/storefront");
  revalidatePath("/");
  revalidatePath("/shop");
  return { ok: true, message: id ? "Collection updated." : "Collection created." };
}

export async function addProductToCollection(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const parsed = collectionProductInputSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("collection_products")
    .upsert(parsed.data, { onConflict: "collection_id,product_id" });

  if (error) return databaseErrorToFormState(error, "addProductToCollection");

  revalidatePath("/admin/storefront");
  revalidatePath("/");
  revalidatePath("/shop");
  return { ok: true, message: "Product added to the collection." };
}

export async function removeProductFromCollection(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const collectionId = formData.get("collection_id");
  const productId = formData.get("product_id");

  if (typeof collectionId !== "string" || typeof productId !== "string") {
    return { ok: false, message: "Missing the product to remove." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("collection_products")
    .delete()
    .eq("collection_id", collectionId)
    .eq("product_id", productId);

  if (error) return databaseErrorToFormState(error, "removeProductFromCollection");

  revalidatePath("/admin/storefront");
  revalidatePath("/");
  revalidatePath("/shop");
  return { ok: true, message: "Product removed from the collection." };
}

/**
 * Sets a category's hero image to a path already uploaded to the
 * storefront-images bucket.
 *
 * Deliberately narrow rather than reusing saveCategory from actions/catalogue.ts:
 * that action validates and writes every category field at once, which would
 * force this image-only form to resubmit name/slug/description too. Mirrors
 * setPrimaryImage's shape in actions/catalogue.ts.
 */
export async function setCategoryImage(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const parsed = categoryImageInputSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("categories")
    .update({ image_path: parsed.data.image_path })
    .eq("id", parsed.data.category_id);

  if (error) return databaseErrorToFormState(error, "setCategoryImage");

  revalidatePath("/admin/storefront");
  revalidatePath("/admin/catalogue");
  revalidatePath("/");
  revalidatePath("/shop");
  return { ok: true, message: "Category image updated." };
}
