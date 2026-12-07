"use client";

import { useActionState, useState } from "react";

import { SubmitButton } from "@/components/admin/ActionForm";
import { Field, Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/surfaces";
import { saveCoupon } from "@/lib/actions/coupons";
import type { CouponRow } from "@/lib/services/coupons";

export function CouponForm({ coupon }: { coupon?: CouponRow }) {
  const [state, formAction] = useActionState(saveCoupon, undefined);
  const [discountType, setDiscountType] = useState(coupon?.discount_type ?? "percent");

  return (
    <form action={formAction} className="space-y-3 rounded-xl border border-line bg-surface p-4">
      {coupon && <input type="hidden" name="id" value={coupon.id} />}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Code" htmlFor="code" required errors={state?.fieldErrors?.code}>
          <Input id="code" name="code" defaultValue={coupon?.code} placeholder="WELCOME10" />
        </Field>
        <Field label="Description" htmlFor="description">
          <Input id="description" name="description" defaultValue={coupon?.description ?? ""} />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Discount type" htmlFor="discount_type" required>
          <Select
            id="discount_type"
            name="discount_type"
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as "percent" | "fixed")}
          >
            <option value="percent">Percent</option>
            <option value="fixed">Fixed amount</option>
          </Select>
        </Field>

        {discountType === "percent" ? (
          <Field label="Percent off" htmlFor="percent_value" required errors={state?.fieldErrors?.percent_value}>
            <Input
              id="percent_value"
              name="percent_value"
              type="number"
              min={1}
              max={100}
              defaultValue={coupon?.discount_type === "percent" ? coupon.value : 10}
            />
          </Field>
        ) : (
          <Field label="Amount off (₹)" htmlFor="fixed_value" required errors={state?.fieldErrors?.fixed_value}>
            <Input
              id="fixed_value"
              name="fixed_value"
              type="number"
              min={1}
              defaultValue={coupon?.discount_type === "fixed" ? coupon.value / 100 : 50}
            />
          </Field>
        )}

        <Field label="Max discount (₹, percent only)" htmlFor="max_discount_rupees">
          <Input
            id="max_discount_rupees"
            name="max_discount_rupees"
            type="number"
            min={0}
            defaultValue={coupon?.max_discount_paise ? coupon.max_discount_paise / 100 : ""}
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Minimum order (₹)" htmlFor="min_order_rupees">
          <Input
            id="min_order_rupees"
            name="min_order_rupees"
            type="number"
            min={0}
            defaultValue={coupon ? coupon.min_order_paise / 100 : 0}
          />
        </Field>
        <Field label="Total uses allowed" htmlFor="usage_limit_total">
          <Input
            id="usage_limit_total"
            name="usage_limit_total"
            type="number"
            min={1}
            defaultValue={coupon?.usage_limit_total ?? ""}
          />
        </Field>
        <Field label="Uses per customer" htmlFor="usage_limit_per_customer">
          <Input
            id="usage_limit_per_customer"
            name="usage_limit_per_customer"
            type="number"
            min={1}
            defaultValue={coupon?.usage_limit_per_customer ?? 1}
          />
        </Field>
      </div>

      <Field label="Valid until (optional)" htmlFor="valid_until">
        <Input
          id="valid_until"
          name="valid_until"
          type="date"
          defaultValue={coupon?.valid_until?.slice(0, 10) ?? ""}
        />
      </Field>

      <label className="flex items-center gap-2 text-sm text-text-strong">
        <input
          type="checkbox"
          name="is_active"
          value="true"
          defaultChecked={coupon?.is_active ?? true}
          className="size-4 rounded border-line-strong"
        />
        Active
      </label>

      <SubmitButton>{coupon ? "Save changes" : "Create coupon"}</SubmitButton>
      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}
    </form>
  );
}
