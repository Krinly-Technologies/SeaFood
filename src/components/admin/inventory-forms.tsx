"use client";

import { useActionState } from "react";

import { SubmitButton } from "@/components/admin/ActionForm";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/surfaces";
import {
  adjustStock,
  receiveStock,
  recordOfflineSale,
  recordWastage,
} from "@/lib/actions/inventory";

export type ProductOption = { id: string; name_en: string };

function ProductPicker({
  products,
  errors,
}: {
  products: ProductOption[];
  errors?: string[];
}) {
  return (
    <Field label="Product" htmlFor="product_id" required errors={errors}>
      <Select name="product_id" required defaultValue="">
        <option value="" disabled>
          Choose a product…
        </option>
        {products.map((product) => (
          <option key={product.id} value={product.id}>
            {product.name_en}
          </option>
        ))}
      </Select>
    </Field>
  );
}

export function ReceiveStockForm({ products }: { products: ProductOption[] }) {
  const [state, formAction] = useActionState(receiveStock, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <ProductPicker products={products} errors={state?.fieldErrors?.product_id} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Quantity received"
          htmlFor="received_qty_g"
          hint="In kilograms. Decimals are fine."
          required
          errors={state?.fieldErrors?.received_qty_g}
        >
          <Input
            name="received_qty_g"
            type="number"
            step="0.001"
            min="0.001"
            inputMode="decimal"
            required
          />
        </Field>

        <Field
          label="Procurement cost per kg"
          htmlFor="procurement_cost_paise_per_kg"
          hint="Optional. Kept per batch for margin reporting."
          errors={state?.fieldErrors?.procurement_cost_paise_per_kg}
        >
          <Input
            name="procurement_cost_paise_per_kg"
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
          />
        </Field>

        <Field label="Source" htmlFor="source_name" errors={state?.fieldErrors?.source_name}>
          <Input name="source_name" placeholder="e.g. Kasimedu harbour" />
        </Field>

        <Field
          label="Business date"
          htmlFor="business_date"
          hint="Leave blank for today."
          errors={state?.fieldErrors?.business_date}
        >
          <Input name="business_date" type="date" />
        </Field>
      </div>

      <Field label="Notes" htmlFor="notes" errors={state?.fieldErrors?.notes}>
        <Textarea name="notes" rows={2} />
      </Field>

      {state?.message && (
        <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>
      )}

      <SubmitButton pendingLabel="Recording…">Record receipt</SubmitButton>
    </form>
  );
}

export function OfflineSaleForm({ products }: { products: ProductOption[] }) {
  const [state, formAction] = useActionState(recordOfflineSale, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <p className="text-xs text-text-muted">
        Counter sales draw on the same stock as the website, so recording them here
        keeps online availability honest.
      </p>

      <ProductPicker products={products} errors={state?.fieldErrors?.product_id} />

      <Field
        label="Quantity sold"
        htmlFor="qty_g"
        hint="In kilograms."
        required
        errors={state?.fieldErrors?.qty_g}
      >
        <Input name="qty_g" type="number" step="0.001" min="0.001" inputMode="decimal" required />
      </Field>

      <Field label="Note" htmlFor="note" errors={state?.fieldErrors?.note}>
        <Input name="note" placeholder="Optional" />
      </Field>

      {state?.message && (
        <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>
      )}

      <SubmitButton pendingLabel="Recording…">Record counter sale</SubmitButton>
    </form>
  );
}

export function WastageForm({ products }: { products: ProductOption[] }) {
  const [state, formAction] = useActionState(recordWastage, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <ProductPicker products={products} errors={state?.fieldErrors?.product_id} />

      <Field
        label="Quantity written off"
        htmlFor="qty_g"
        hint="In kilograms."
        required
        errors={state?.fieldErrors?.qty_g}
      >
        <Input name="qty_g" type="number" step="0.001" min="0.001" inputMode="decimal" required />
      </Field>

      <Field
        label="Reason"
        htmlFor="reason"
        hint="Required — wastage without a reason cannot be audited."
        required
        errors={state?.fieldErrors?.reason}
      >
        <Input name="reason" placeholder="e.g. unsold at close of day" required />
      </Field>

      {state?.message && (
        <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>
      )}

      <SubmitButton variant="danger" pendingLabel="Recording…">
        Record wastage
      </SubmitButton>
    </form>
  );
}

export function AdjustStockForm({ products }: { products: ProductOption[] }) {
  const [state, formAction] = useActionState(adjustStock, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <p className="text-xs text-text-muted">
        For stock-take corrections. A negative figure cannot eat into stock already
        held by a live checkout.
      </p>

      <ProductPicker products={products} errors={state?.fieldErrors?.product_id} />

      <Field
        label="Correction"
        htmlFor="delta_g"
        hint="In kilograms. Use a negative number to reduce, e.g. -1.5"
        required
        errors={state?.fieldErrors?.delta_g}
      >
        <Input name="delta_g" type="number" step="0.001" inputMode="decimal" required />
      </Field>

      <Field label="Reason" htmlFor="reason" required errors={state?.fieldErrors?.reason}>
        <Input name="reason" placeholder="e.g. weighing error at intake" required />
      </Field>

      {state?.message && (
        <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>
      )}

      <SubmitButton variant="secondary" pendingLabel="Correcting…">
        Apply correction
      </SubmitButton>
    </form>
  );
}
