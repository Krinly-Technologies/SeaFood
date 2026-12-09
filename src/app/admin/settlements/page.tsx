import type { Metadata } from "next";

import { CreateSettlementButton, ConfirmSettlementButton } from "@/components/admin/SettlementForms";
import { Badge, Card, CardBody, CardHeader, CardTitle, EmptyState, PageHeader } from "@/components/ui/surfaces";
import { requireAdmin } from "@/lib/auth/dal";
import { formatPaise, formatTimestamp } from "@/lib/format";
import { listCashBalances, listSettlements } from "@/lib/services/dispatch";

export const metadata: Metadata = { title: "COD settlements" };

export default async function AdminSettlementsPage() {
  await requireAdmin();
  const balances = await listCashBalances();
  const settlements = await listSettlements();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cash on Delivery settlements"
        description="Cash each rider is currently holding, and the handover history."
      />

      <Card>
        <CardHeader>
          <CardTitle>Rider cash balances</CardTitle>
        </CardHeader>
        <CardBody className="space-y-3">
          {balances.length === 0 ? (
            <EmptyState title="No riders yet" />
          ) : (
            balances.map((balance) => (
              <div
                key={balance.rider_profile_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm"
              >
                <div>
                  <p className="font-medium text-text-strong">{balance.rider_code}</p>
                  <p className="text-xs text-text-faint">
                    {balance.unsettled_order_count} order(s) collected, not yet handed over
                  </p>
                  {(balance.pending_collection_paise ?? 0) > 0 && (
                    <p className="text-xs text-warning">
                      {formatPaise(balance.pending_collection_paise ?? 0)} still outstanding (delivered, not
                      yet collected)
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="numeric text-base font-semibold text-text-strong">
                    {formatPaise(balance.uncollected_cash_paise ?? 0)}
                  </span>
                  {(balance.uncollected_cash_paise ?? 0) > 0 && balance.rider_profile_id && (
                    <CreateSettlementButton riderProfileId={balance.rider_profile_id} />
                  )}
                </div>
              </div>
            ))
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Settlement history</CardTitle>
        </CardHeader>
        <CardBody className="space-y-3">
          {settlements.length === 0 ? (
            <EmptyState title="No settlements yet" />
          ) : (
            settlements.map((settlement) => (
              <div
                key={settlement.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm"
              >
                <div>
                  <p className="font-medium text-text-strong">
                    {formatPaise(settlement.collected_total_paise)} · {settlement.order_count} order(s)
                  </p>
                  <p className="text-xs text-text-faint">{formatTimestamp(settlement.created_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={settlement.status === "settled" ? "success" : "warning"}>
                    {settlement.status}
                  </Badge>
                  {settlement.status === "pending" && (
                    <ConfirmSettlementButton settlementId={settlement.id} />
                  )}
                </div>
              </div>
            ))
          )}
        </CardBody>
      </Card>
    </div>
  );
}
