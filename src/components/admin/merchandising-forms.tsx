"use client";

import { useActionState, useState } from "react";
import Image from "next/image";

import { ActionForm, SubmitButton } from "@/components/admin/ActionForm";
import MerchandisingImageUploader from "@/components/admin/MerchandisingImageUploader";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/surfaces";
import {
  addProductToCollection,
  removeProductFromCollection,
  saveBanner,
  saveCollection,
  setCategoryImage,
} from "@/lib/actions/merchandising";
import { resolveStorefrontImage } from "@/lib/format";

function ActiveToggle({ defaultChecked = true }: { defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm text-text-strong">
      <input
        type="checkbox"
        name="is_active"
        defaultChecked={defaultChecked}
        className="size-4 rounded border-line-strong accent-ink"
      />
      Active
    </label>
  );
}

// "2026-12-06T18:30:00+00:00" -> "2026-12-07T00:00" for a datetime-local
// input showing IST, the store's only timezone (see business_today()).
function toIstDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const ist = new Date(new Date(iso).getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 16);
}

export function BannerForm({
  initial,
}: {
  initial?: {
    id: string;
    title: string | null;
    subtitle: string | null;
    cta_label: string | null;
    cta_href: string | null;
    image_path_desktop: string;
    image_path_mobile: string | null;
    sort_order: number;
    is_active: boolean;
    start_at: string | null;
    end_at: string | null;
  };
}) {
  const [state, formAction] = useActionState(saveBanner, undefined);
  const [desktopPath, setDesktopPath] = useState(initial?.image_path_desktop ?? "");
  const [mobilePath, setMobilePath] = useState(initial?.image_path_mobile ?? "");

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="image_path_desktop" value={desktopPath} />
      <input type="hidden" name="image_path_mobile" value={mobilePath} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          {desktopPath && (
            <div className="relative aspect-video overflow-hidden rounded-lg bg-surface-sunken">
              <Image
                src={resolveStorefrontImage(desktopPath)}
                alt=""
                fill
                sizes="(min-width: 640px) 50vw, 100vw"
                className="object-cover"
              />
            </div>
          )}
          <MerchandisingImageUploader
            kind="banner_desktop"
            label="Desktop image"
            hint="Recommended 1920×720. JPEG, PNG or WebP, up to 5 MB."
            onUploaded={setDesktopPath}
          />
          {state?.fieldErrors?.image_path_desktop && (
            <p className="text-xs font-medium text-danger">
              {state.fieldErrors.image_path_desktop.join(" ")}
            </p>
          )}
        </div>

        <div className="space-y-2">
          {mobilePath && (
            <div className="relative aspect-[3/4] w-40 overflow-hidden rounded-lg bg-surface-sunken">
              <Image
                src={resolveStorefrontImage(mobilePath)}
                alt=""
                fill
                sizes="160px"
                className="object-cover"
              />
            </div>
          )}
          <MerchandisingImageUploader
            kind="banner_mobile"
            label="Mobile image (optional)"
            hint="Recommended 750×1000. Falls back to the desktop image if left blank."
            onUploaded={setMobilePath}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" htmlFor="title" errors={state?.fieldErrors?.title}>
          <Input name="title" defaultValue={initial?.title ?? ""} />
        </Field>
        <Field label="Subtitle" htmlFor="subtitle" errors={state?.fieldErrors?.subtitle}>
          <Input name="subtitle" defaultValue={initial?.subtitle ?? ""} />
        </Field>
        <Field label="Button label" htmlFor="cta_label" errors={state?.fieldErrors?.cta_label}>
          <Input name="cta_label" placeholder="Order now" defaultValue={initial?.cta_label ?? ""} />
        </Field>
        <Field
          label="Button destination"
          htmlFor="cta_href"
          hint="e.g. /shop or /shop?category=fish"
          errors={state?.fieldErrors?.cta_href}
        >
          <Input name="cta_href" defaultValue={initial?.cta_href ?? ""} />
        </Field>
      </div>

      <fieldset className="space-y-3 rounded-lg border border-line p-4">
        <legend className="px-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
          Optional display window
        </legend>
        <p className="text-xs text-text-muted">
          Leave blank to show as soon as it is active, with no end date.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" htmlFor="start_at" errors={state?.fieldErrors?.start_at}>
            <Input
              name="start_at"
              type="datetime-local"
              defaultValue={toIstDatetimeLocal(initial?.start_at)}
            />
          </Field>
          <Field label="Ends" htmlFor="end_at" errors={state?.fieldErrors?.end_at}>
            <Input
              name="end_at"
              type="datetime-local"
              defaultValue={toIstDatetimeLocal(initial?.end_at)}
            />
          </Field>
        </div>
      </fieldset>

      <div className="flex items-end gap-6">
        <Field label="Sort order" htmlFor="sort_order" errors={state?.fieldErrors?.sort_order}>
          <Input
            name="sort_order"
            type="number"
            defaultValue={initial?.sort_order ?? 0}
            className="w-24"
          />
        </Field>
        <ActiveToggle defaultChecked={initial?.is_active ?? true} />
      </div>

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}

      <SubmitButton>{initial ? "Save banner" : "Create banner"}</SubmitButton>
    </form>
  );
}

export function CollectionForm({
  initial,
}: {
  initial?: {
    id: string;
    slug: string;
    title_en: string;
    title_ta: string | null;
    subtitle: string | null;
    sort_order: number;
    is_active: boolean;
  };
}) {
  const [state, formAction] = useActionState(saveCollection, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {initial && <input type="hidden" name="id" value={initial.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title (English)" htmlFor="title_en" required errors={state?.fieldErrors?.title_en}>
          <Input name="title_en" defaultValue={initial?.title_en} required />
        </Field>
        <Field label="Title (Tamil)" htmlFor="title_ta" errors={state?.fieldErrors?.title_ta}>
          <Input name="title_ta" defaultValue={initial?.title_ta ?? ""} lang="ta" />
        </Field>
        <Field
          label="URL slug"
          htmlFor="slug"
          hint="e.g. bestsellers, today-fresh-catch"
          required
          errors={state?.fieldErrors?.slug}
        >
          <Input name="slug" defaultValue={initial?.slug} required />
        </Field>
        <Field label="Sort order" htmlFor="sort_order" errors={state?.fieldErrors?.sort_order}>
          <Input name="sort_order" type="number" defaultValue={initial?.sort_order ?? 0} />
        </Field>
      </div>

      <Field label="Subtitle" htmlFor="subtitle" errors={state?.fieldErrors?.subtitle}>
        <Textarea name="subtitle" rows={2} defaultValue={initial?.subtitle ?? ""} />
      </Field>

      <ActiveToggle defaultChecked={initial?.is_active ?? true} />

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}

      <SubmitButton>{initial ? "Save collection" : "Create collection"}</SubmitButton>
    </form>
  );
}

export function CollectionProductPicker({
  collectionId,
  products,
  members,
}: {
  collectionId: string;
  products: Array<{ id: string; name_en: string }>;
  members: Array<{ sort_order: number; products: { id: string; name_en: string } }>;
}) {
  const [state, formAction] = useActionState(addProductToCollection, undefined);
  const memberIds = new Set(members.map((m) => m.products.id));
  const available = products.filter((p) => !memberIds.has(p.id));

  return (
    <div className="space-y-4">
      {members.length > 0 ? (
        <ul className="divide-y divide-line">
          {members.map((member) => (
            <li
              key={member.products.id}
              className="flex items-center justify-between gap-3 py-2"
            >
              <span className="text-sm text-text-strong">{member.products.name_en}</span>
              <ActionForm
                action={removeProductFromCollection}
                fields={{ collection_id: collectionId, product_id: member.products.id }}
                confirm="Remove this product from the collection?"
              >
                Remove
              </ActionForm>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-text-muted">No products in this collection yet.</p>
      )}

      {available.length > 0 && (
        <form action={formAction} className="flex flex-wrap items-end gap-3" noValidate>
          <input type="hidden" name="collection_id" value={collectionId} />

          <Field
            label="Add a product"
            htmlFor={`add-product-${collectionId}`}
            required
            errors={state?.fieldErrors?.product_id}
            className="min-w-48 flex-1"
          >
            <Select name="product_id" defaultValue="" required>
              <option value="" disabled>
                Choose…
              </option>
              {available.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name_en}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Sort order"
            htmlFor={`sort-${collectionId}`}
            errors={state?.fieldErrors?.sort_order}
          >
            <Input name="sort_order" type="number" defaultValue={members.length} className="w-24" />
          </Field>

          <div className="pb-0.5">
            <SubmitButton variant="secondary" size="sm">
              Add
            </SubmitButton>
          </div>
        </form>
      )}

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}
    </div>
  );
}

export function CategoryImageForm({
  categoryId,
  nameEn,
  currentImagePath,
}: {
  categoryId: string;
  nameEn: string;
  currentImagePath: string | null;
}) {
  const [state, formAction] = useActionState(setCategoryImage, undefined);
  const [imagePath, setImagePath] = useState(currentImagePath ?? "");

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="category_id" value={categoryId} />
      <input type="hidden" name="image_path" value={imagePath} />

      <div className="flex items-start gap-4">
        <div className="relative aspect-square w-20 shrink-0 overflow-hidden rounded-lg bg-surface-sunken">
          {imagePath && (
            <Image
              src={resolveStorefrontImage(imagePath)}
              alt=""
              fill
              sizes="80px"
              className="object-cover"
            />
          )}
        </div>
        <div className="flex-1 space-y-3">
          <p className="text-sm font-medium text-text-strong">{nameEn}</p>
          <MerchandisingImageUploader
            kind="category"
            label="Replace photo"
            hint="Recommended 800×1000, portrait. JPEG, PNG or WebP, up to 5 MB."
            onUploaded={setImagePath}
          />
        </div>
      </div>

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}

      <SubmitButton size="sm" disabled={!imagePath}>
        Save image
      </SubmitButton>
    </form>
  );
}
