import type { Metadata } from "next";

import { ActionForm } from "@/components/admin/ActionForm";
import { CouponForm } from "@/components/admin/coupon-forms";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
} from "@/components/ui/surfaces";
import { Table, TBody, TD, TDNum, TH, THNum, THead, TR, TableWrap } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/dal";
import { toggleCouponActive } from "@/lib/actions/coupons";
import { formatPaiseShort } from "@/lib/format";
import { listCoupons } from "@/lib/services/coupons";

export const metadata: Metadata = { title: "Coupons" };

export default async function AdminCouponsPage() {
  await requireAdmin();
  const coupons = await listCoupons();

  return (
    <div className="space-y-6">
      <PageHeader title="Coupons" description="Simple percentage or fixed-value discounts with usage limits." />

      <Card>
        <CardHeader>
          <CardTitle>New coupon</CardTitle>
        </CardHeader>
        <CardBody>
          <CouponForm />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>All coupons</CardTitle>
        </CardHeader>
        {coupons.length === 0 ? (
          <EmptyState title="No coupons yet" description="Create one above." />
        ) : (
          <>
            {/* Narrow viewports: a card list, not a horizontally-scrolling table. */}
            <div className="space-y-2 p-3 sm:hidden">
              {coupons.map((coupon) => (
                <div key={coupon.id} className="rounded-xl border border-line bg-surface p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium text-text-strong">{coupon.code}</span>
                    <Badge tone={coupon.is_active ? "success" : "neutral"}>
                      {coupon.is_active ? "Active" : "Disabled"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-text-muted">
                    {coupon.discount_type === "percent"
                      ? `${coupon.value}% off${coupon.max_discount_paise ? ` (max ${formatPaiseShort(coupon.max_discount_paise)})` : ""}`
                      : `${formatPaiseShort(coupon.value)} off`}
                    , min {formatPaiseShort(coupon.min_order_paise)}
                  </p>
                  <p className="mt-1 text-xs text-text-faint">
                    Used {coupon.used_count}
                    {coupon.usage_limit_total ? ` / ${coupon.usage_limit_total}` : ""} ·{" "}
                    {coupon.usage_limit_per_customer}/customer
                  </p>
                  <div className="mt-2">
                    <ActionForm
                      action={toggleCouponActive}
                      fields={{ id: coupon.id, is_active: coupon.is_active ? "false" : "true" }}
                      size="sm"
                      variant="secondary"
                    >
                      {coupon.is_active ? "Disable" : "Enable"}
                    </ActionForm>
                  </div>
                </div>
              ))}
            </div>

            {/* Wider viewports: the dense table. */}
            <TableWrap className="hidden sm:block">
              <Table>
                <THead>
                  <TR>
                    <TH>Code</TH>
                    <TH>Discount</TH>
                    <TH>Min order</TH>
                    <TH>Usage</TH>
                    <TH>Status</TH>
                    <THNum>Actions</THNum>
                  </TR>
                </THead>
                <TBody>
                  {coupons.map((coupon) => (
                    <TR key={coupon.id}>
                      <TD className="font-medium text-text-strong">{coupon.code}</TD>
                      <TD>
                        {coupon.discount_type === "percent"
                          ? `${coupon.value}% off${coupon.max_discount_paise ? ` (max ${formatPaiseShort(coupon.max_discount_paise)})` : ""}`
                          : `${formatPaiseShort(coupon.value)} off`}
                      </TD>
                      <TD>{formatPaiseShort(coupon.min_order_paise)}</TD>
                      <TD className="numeric">
                        {coupon.used_count}
                        {coupon.usage_limit_total ? ` / ${coupon.usage_limit_total}` : ""}
                        <span className="text-text-faint"> · {coupon.usage_limit_per_customer}/customer</span>
                      </TD>
                      <TD>
                        <Badge tone={coupon.is_active ? "success" : "neutral"}>
                          {coupon.is_active ? "Active" : "Disabled"}
                        </Badge>
                      </TD>
                      <TDNum>
                        <ActionForm
                          action={toggleCouponActive}
                          fields={{ id: coupon.id, is_active: coupon.is_active ? "false" : "true" }}
                          size="sm"
                          variant="secondary"
                        >
                          {coupon.is_active ? "Disable" : "Enable"}
                        </ActionForm>
                      </TDNum>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          </>
        )}
      </Card>
    </div>
  );
}
