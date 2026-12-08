"use client";

import { useActionState, useState } from "react";
import Image from "next/image";

import { SubmitButton } from "@/components/admin/ActionForm";
import MerchandisingImageUploader from "@/components/admin/MerchandisingImageUploader";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/surfaces";
import {
  saveCategory,
  saveComboItem,
  saveCuttingOption,
  saveProduct,
  saveProductCuttingOption,
  saveVariant,
} from "@/lib/actions/catalogue";
import { paiseToRupees, resolveStorefrontImage } from "@/lib/format";

// Amounts are stored in paise and edited in rupees; the schemas convert back.
const rupees = (paise: number | null | undefined) =>
  paise === null || paise === undefined ? "" : String(paiseToRupees(paise));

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

function ComboToggle({ defaultChecked = false }: { defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm text-text-strong">
      <input
        type="checkbox"
        name="is_combo"
        defaultChecked={defaultChecked}
        className="size-4 rounded border-line-strong accent-ink"
      />
      This is a combo (a bundle of other products)
    </label>
  );
}

export function CategoryForm({
  initial,
}: {
  initial?: {
    id: string;
    slug: string;
    name_en: string;
    name_ta: string | null;
    description: string | null;
    image_path: string | null;
    meta_title: string | null;
    meta_description: string | null;
    sort_order: number;
    is_active: boolean;
  };
}) {
  const [state, formAction] = useActionState(saveCategory, undefined);
  const [imagePath, setImagePath] = useState(initial?.image_path ?? "");

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="image_path" value={imagePath} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name (English)" htmlFor="name_en" required errors={state?.fieldErrors?.name_en}>
          <Input name="name_en" defaultValue={initial?.name_en} required />
        </Field>

        <Field label="Name (Tamil)" htmlFor="name_ta" errors={state?.fieldErrors?.name_ta}>
          <Input name="name_ta" defaultValue={initial?.name_ta ?? ""} lang="ta" />
        </Field>

        <Field
          label="URL slug"
          htmlFor="slug"
          hint="Lowercase with hyphens, e.g. fresh-fish"
          required
          errors={state?.fieldErrors?.slug}
        >
          <Input name="slug" defaultValue={initial?.slug} required />
        </Field>

        <Field label="Sort order" htmlFor="sort_order" errors={state?.fieldErrors?.sort_order}>
          <Input name="sort_order" type="number" defaultValue={initial?.sort_order ?? 0} />
        </Field>
      </div>

      <div className="flex items-start gap-4">
        {imagePath && (
          <div className="relative aspect-square w-20 shrink-0 overflow-hidden rounded-lg bg-surface-sunken">
            <Image
              src={resolveStorefrontImage(imagePath)}
              alt=""
              fill
              sizes="80px"
              className="object-cover"
            />
          </div>
        )}
        <div className="flex-1">
          <MerchandisingImageUploader
            kind="category"
            label="Category photo"
            hint="Recommended 800×1000, portrait. JPEG, PNG or WebP, up to 5 MB."
            onUploaded={setImagePath}
          />
          {state?.fieldErrors?.image_path?.length ? (
            <p className="mt-1 text-xs font-medium text-danger">
              {state.fieldErrors.image_path.join(" ")}
            </p>
          ) : null}
        </div>
      </div>

      <Field label="Description" htmlFor="description" errors={state?.fieldErrors?.description}>
        <Textarea name="description" rows={2} defaultValue={initial?.description ?? ""} />
      </Field>

      <fieldset className="space-y-3 rounded-lg border border-line p-4">
        <legend className="px-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
          Search appearance (optional)
        </legend>
        <Field
          label="Meta title"
          htmlFor="meta_title"
          hint="Shown as the page title in search results. Falls back to the English name. ~60 characters."
          errors={state?.fieldErrors?.meta_title}
        >
          <Input name="meta_title" defaultValue={initial?.meta_title ?? ""} />
        </Field>
        <Field
          label="Meta description"
          htmlFor="meta_description"
          hint="Shown under the title in search results. Falls back to the description above. ~155 characters."
          errors={state?.fieldErrors?.meta_description}
        >
          <Textarea name="meta_description" rows={2} defaultValue={initial?.meta_description ?? ""} />
        </Field>
      </fieldset>

      <ActiveToggle defaultChecked={initial?.is_active ?? true} />

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}

      <SubmitButton>{initial ? "Save category" : "Create category"}</SubmitButton>
    </form>
  );
}

export function ProductForm({
  categories,
  initial,
}: {
  categories: Array<{ id: string; name_en: string }>;
  initial?: {
    id: string;
    category_id: string;
    slug: string;
    name_en: string;
    name_ta: string | null;
    description_en: string | null;
    description_ta: string | null;
    meta_title: string | null;
    meta_description: string | null;
    gross_weight_g: number | null;
    net_weight_min_g: number | null;
    net_weight_max_g: number | null;
    low_stock_threshold_g: number;
    sort_order: number;
    is_active: boolean;
    is_combo: boolean;
  };
}) {
  const [state, formAction] = useActionState(saveProduct, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {initial && <input type="hidden" name="id" value={initial.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Name (English)"
          htmlFor="name_en"
          required
          errors={state?.fieldErrors?.name_en}
        >
          <Input name="name_en" defaultValue={initial?.name_en} required />
        </Field>

        <Field
          label="Name (Tamil)"
          htmlFor="name_ta"
          hint="Shown alongside the English name."
          errors={state?.fieldErrors?.name_ta}
        >
          <Input name="name_ta" defaultValue={initial?.name_ta ?? ""} lang="ta" />
        </Field>

        <Field
          label="Category"
          htmlFor="category_id"
          required
          errors={state?.fieldErrors?.category_id}
        >
          <Select name="category_id" defaultValue={initial?.category_id ?? ""} required>
            <option value="" disabled>
              Choose a category…
            </option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name_en}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="URL slug" htmlFor="slug" required errors={state?.fieldErrors?.slug}>
          <Input name="slug" defaultValue={initial?.slug} required />
        </Field>
      </div>

      <fieldset className="space-y-3 rounded-lg border border-line p-4">
        <legend className="px-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
          Weights & yield
        </legend>
        <p className="text-xs text-text-muted">
          All in grams. The cleaned-weight range is an estimate shown to customers —
          set it from your own experience, nothing is assumed.
        </p>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Whole weight"
            htmlFor="gross_weight_g"
            hint="One typical specimen"
            errors={state?.fieldErrors?.gross_weight_g}
          >
            <Input
              name="gross_weight_g"
              type="number"
              min="1"
              defaultValue={initial?.gross_weight_g ?? ""}
            />
          </Field>

          <Field
            label="Cleaned, min"
            htmlFor="net_weight_min_g"
            errors={state?.fieldErrors?.net_weight_min_g}
          >
            <Input
              name="net_weight_min_g"
              type="number"
              min="1"
              defaultValue={initial?.net_weight_min_g ?? ""}
            />
          </Field>

          <Field
            label="Cleaned, max"
            htmlFor="net_weight_max_g"
            errors={state?.fieldErrors?.net_weight_max_g}
          >
            <Input
              name="net_weight_max_g"
              type="number"
              min="1"
              defaultValue={initial?.net_weight_max_g ?? ""}
            />
          </Field>
        </div>

        <Field
          label="Low-stock threshold"
          htmlFor="low_stock_threshold_g"
          hint="Grams. The dashboard warns below this."
          errors={state?.fieldErrors?.low_stock_threshold_g}
        >
          <Input
            name="low_stock_threshold_g"
            type="number"
            min="0"
            defaultValue={initial?.low_stock_threshold_g ?? 2000}
          />
        </Field>
      </fieldset>

      <Field
        label="Description (English)"
        htmlFor="description_en"
        errors={state?.fieldErrors?.description_en}
      >
        <Textarea name="description_en" rows={2} defaultValue={initial?.description_en ?? ""} />
      </Field>

      <Field
        label="Description (Tamil)"
        htmlFor="description_ta"
        errors={state?.fieldErrors?.description_ta}
      >
        <Textarea
          name="description_ta"
          rows={2}
          defaultValue={initial?.description_ta ?? ""}
          lang="ta"
        />
      </Field>

      <fieldset className="space-y-3 rounded-lg border border-line p-4">
        <legend className="px-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
          Search appearance (optional)
        </legend>
        <Field
          label="Meta title"
          htmlFor="meta_title"
          hint="Shown as the page title in search results. Falls back to the English name. ~60 characters."
          errors={state?.fieldErrors?.meta_title}
        >
          <Input name="meta_title" defaultValue={initial?.meta_title ?? ""} />
        </Field>
        <Field
          label="Meta description"
          htmlFor="meta_description"
          hint="Shown under the title in search results. Falls back to the English description. ~155 characters."
          errors={state?.fieldErrors?.meta_description}
        >
          <Textarea name="meta_description" rows={2} defaultValue={initial?.meta_description ?? ""} />
        </Field>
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

      <ComboToggle defaultChecked={initial?.is_combo ?? false} />
      {initial?.is_combo && (
        <p className="text-xs text-text-muted">
          A combo&apos;s pack and price are set from its components below, not from a normal
          weight pack — add its components first, then come back to set the bundle price.
        </p>
      )}

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}

      <SubmitButton>{initial ? "Save product" : "Create product"}</SubmitButton>
    </form>
  );
}

export function VariantForm({
  productId,
  initial,
}: {
  productId: string;
  initial?: {
    id: string;
    label: string;
    pack_weight_g: number;
    price_paise: number;
    cleaning_charge_paise: number;
    estimated_net_weight_min_g: number | null;
    estimated_net_weight_max_g: number | null;
    sort_order: number;
    is_active: boolean;
  };
}) {
  const [state, formAction] = useActionState(saveVariant, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="product_id" value={productId} />
      {initial && <input type="hidden" name="id" value={initial.id} />}

      <p className="text-xs text-text-muted">
        Every pack of this fish draws on the same raw stock. The pack weight is how
        many grams one pack takes out of it.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Label"
          htmlFor="label"
          hint="What the customer sees, e.g. 500 g pack"
          required
          errors={state?.fieldErrors?.label}
        >
          <Input name="label" defaultValue={initial?.label} required />
        </Field>

        <Field
          label="Pack weight"
          htmlFor="pack_weight_g"
          hint="Grams drawn from stock per pack"
          required
          errors={state?.fieldErrors?.pack_weight_g}
        >
          <Input
            name="pack_weight_g"
            type="number"
            min="1"
            defaultValue={initial?.pack_weight_g}
            required
          />
        </Field>

        <Field
          label="Price"
          htmlFor="price_paise"
          hint="Rupees per pack"
          required
          errors={state?.fieldErrors?.price_paise}
        >
          <Input
            name="price_paise"
            type="number"
            step="0.01"
            min="0.01"
            inputMode="decimal"
            defaultValue={rupees(initial?.price_paise)}
            required
          />
        </Field>

        <Field
          label="Cleaning charge"
          htmlFor="cleaning_charge_paise"
          hint="Rupees. Leave 0 if included."
          errors={state?.fieldErrors?.cleaning_charge_paise}
        >
          <Input
            name="cleaning_charge_paise"
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            defaultValue={rupees(initial?.cleaning_charge_paise ?? 0)}
          />
        </Field>

        <Field
          label="Cleaned weight, min"
          htmlFor="estimated_net_weight_min_g"
          hint="Grams. Optional."
          errors={state?.fieldErrors?.estimated_net_weight_min_g}
        >
          <Input
            name="estimated_net_weight_min_g"
            type="number"
            min="1"
            defaultValue={initial?.estimated_net_weight_min_g ?? ""}
          />
        </Field>

        <Field
          label="Cleaned weight, max"
          htmlFor="estimated_net_weight_max_g"
          errors={state?.fieldErrors?.estimated_net_weight_max_g}
        >
          <Input
            name="estimated_net_weight_max_g"
            type="number"
            min="1"
            defaultValue={initial?.estimated_net_weight_max_g ?? ""}
          />
        </Field>
      </div>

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

      <SubmitButton>{initial ? "Save pack" : "Add pack"}</SubmitButton>
    </form>
  );
}

export function CuttingOptionForm({
  initial,
}: {
  initial?: {
    id: string;
    code: string;
    name_en: string;
    name_ta: string | null;
    description: string | null;
    sort_order: number;
    is_active: boolean;
  };
}) {
  const [state, formAction] = useActionState(saveCuttingOption, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {initial && <input type="hidden" name="id" value={initial.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name (English)" htmlFor="name_en" required errors={state?.fieldErrors?.name_en}>
          <Input name="name_en" defaultValue={initial?.name_en} required />
        </Field>

        <Field label="Name (Tamil)" htmlFor="name_ta" errors={state?.fieldErrors?.name_ta}>
          <Input name="name_ta" defaultValue={initial?.name_ta ?? ""} lang="ta" />
        </Field>

        <Field
          label="Code"
          htmlFor="code"
          hint="Lowercase with underscores, e.g. curry_cut"
          required
          errors={state?.fieldErrors?.code}
        >
          <Input name="code" defaultValue={initial?.code} required />
        </Field>

        <Field label="Sort order" htmlFor="sort_order" errors={state?.fieldErrors?.sort_order}>
          <Input name="sort_order" type="number" defaultValue={initial?.sort_order ?? 0} />
        </Field>
      </div>

      <Field label="Description" htmlFor="description" errors={state?.fieldErrors?.description}>
        <Input name="description" defaultValue={initial?.description ?? ""} />
      </Field>

      <ActiveToggle defaultChecked={initial?.is_active ?? true} />

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}

      <SubmitButton>{initial ? "Save option" : "Create option"}</SubmitButton>
    </form>
  );
}

/**
 * Enables one cut on one product.
 *
 * Adding a row here is precisely what makes the cut orderable: order_items has a
 * composite foreign key onto this table, so a cut that is not listed is rejected
 * by the database, not merely hidden in the UI.
 */
export function ProductCutForm({
  productId,
  options,
  initial,
}: {
  productId: string;
  options: Array<{ id: string; name_en: string }>;
  initial?: {
    cutting_option_id: string;
    extra_charge_paise: number;
    yield_pct: number | null;
    is_default: boolean;
  };
}) {
  const [state, formAction] = useActionState(saveProductCuttingOption, undefined);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3" noValidate>
      <input type="hidden" name="product_id" value={productId} />

      {initial ? (
        <input type="hidden" name="cutting_option_id" value={initial.cutting_option_id} />
      ) : (
        <Field
          label="Cutting option"
          htmlFor={`cut-${productId}`}
          required
          errors={state?.fieldErrors?.cutting_option_id}
          className="min-w-48 flex-1"
        >
          <Select name="cutting_option_id" defaultValue="" required>
            <option value="" disabled>
              Choose…
            </option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name_en}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <Field
        label="Extra charge"
        htmlFor={`charge-${initial?.cutting_option_id ?? "new"}`}
        hint="Rupees"
        errors={state?.fieldErrors?.extra_charge_paise}
      >
        <Input
          name="extra_charge_paise"
          type="number"
          step="0.01"
          min="0"
          inputMode="decimal"
          defaultValue={rupees(initial?.extra_charge_paise ?? 0)}
          className="w-28"
        />
      </Field>

      <Field
        label="Yield %"
        htmlFor={`yield-${initial?.cutting_option_id ?? "new"}`}
        hint="Edible share"
        errors={state?.fieldErrors?.yield_pct}
      >
        <Input
          name="yield_pct"
          type="number"
          step="0.01"
          min="1"
          max="100"
          inputMode="decimal"
          defaultValue={initial?.yield_pct ?? ""}
          className="w-24"
        />
      </Field>

      <Label className="flex items-center gap-2 pb-2.5 text-sm">
        <input
          type="checkbox"
          name="is_default"
          defaultChecked={initial?.is_default ?? false}
          className="size-4 rounded border-line-strong accent-ink"
        />
        Default
      </Label>

      <div className="pb-0.5">
        <SubmitButton variant="secondary" size="sm">
          {initial ? "Save" : "Add"}
        </SubmitButton>
      </div>

      {state?.message && (
        <div className="w-full">
          <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>
        </div>
      )}
    </form>
  );
}

export function ComboItemForm({
  comboProductId,
  options,
  initial,
}: {
  comboProductId: string;
  options: Array<{ id: string; name_en: string }>;
  initial?: {
    component_product_id: string;
    component_pack_weight_g: number;
    display_label: string | null;
  };
}) {
  const [state, formAction] = useActionState(saveComboItem, undefined);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3" noValidate>
      <input type="hidden" name="combo_product_id" value={comboProductId} />

      <Field
        label="Component"
        htmlFor={`combo-component-${initial?.component_product_id ?? "new"}`}
        required
        errors={state?.fieldErrors?.component_product_id}
        className="min-w-48"
      >
        <Select
          name="component_product_id"
          defaultValue={initial?.component_product_id ?? ""}
          disabled={Boolean(initial)}
          required
        >
          <option value="" disabled>
            Choose…
          </option>
          {options.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name_en}
            </option>
          ))}
        </Select>
      </Field>

      <Field
        label="Grams per combo"
        htmlFor={`combo-weight-${initial?.component_product_id ?? "new"}`}
        hint="Drawn from that product's own stock"
        errors={state?.fieldErrors?.component_pack_weight_g}
      >
        <Input
          name="component_pack_weight_g"
          type="number"
          min="1"
          defaultValue={initial?.component_pack_weight_g ?? ""}
          className="w-32"
        />
      </Field>

      <Field
        label="Label (optional)"
        htmlFor={`combo-label-${initial?.component_product_id ?? "new"}`}
        errors={state?.fieldErrors?.display_label}
      >
        <Input name="display_label" defaultValue={initial?.display_label ?? ""} className="w-40" />
      </Field>

      <div className="pb-0.5">
        <SubmitButton variant="secondary" size="sm">
          {initial ? "Save" : "Add"}
        </SubmitButton>
      </div>

      {state?.message && (
        <div className="w-full">
          <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>
        </div>
      )}
    </form>
  );
}
