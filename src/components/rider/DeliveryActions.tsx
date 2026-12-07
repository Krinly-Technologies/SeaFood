"use client";

import { useActionState, useState } from "react";

import { SubmitButton } from "@/components/admin/ActionForm";
import { Card, CardBody, Notice } from "@/components/ui/surfaces";
import { formatPaise } from "@/lib/format";
import {
  riderConfirmDeliveryAction,
  riderReportFailedDeliveryAction,
  riderStartDeliveryAction,
} from "@/lib/actions/rider";

export default function DeliveryActions({
  orderId,
  status,
  totalPaise,
}: {
  orderId: string;
  status: string;
  totalPaise: number;
}) {
  const [confirmState, confirmAction] = useActionState(riderConfirmDeliveryAction, undefined);
  const [reportState, reportAction] = useActionState(riderReportFailedDeliveryAction, undefined);
  const [startState, startAction] = useActionState(riderStartDeliveryAction, undefined);
  const [showReport, setShowReport] = useState(false);

  if (status === "ready_for_dispatch") {
    return (
      <form action={startAction} className="space-y-2">
        <input type="hidden" name="order_id" value={orderId} />
        <SubmitButton className="w-full" pendingLabel="Starting…">
          Start delivery
        </SubmitButton>
        {startState?.message && <Notice tone={startState.ok ? "success" : "danger"}>{startState.message}</Notice>}
      </form>
    );
  }

  if (status !== "dispatched") {
    return <Notice tone="success">This delivery is already {status}.</Notice>;
  }

  return (
    <div className="space-y-3">
      <Card>
        <CardBody className="space-y-3">
          <p className="text-sm font-medium text-text-strong">Confirm delivery</p>
          <form action={confirmAction} className="space-y-3 text-sm">
            <input type="hidden" name="order_id" value={orderId} />
            <label className="block space-y-1">
              <span className="text-xs font-medium text-text-muted">6-digit PIN from the customer</span>
              <input
                type="text"
                name="pin"
                inputMode="numeric"
                maxLength={6}
                required
                autoComplete="one-time-code"
                className="h-12 w-full rounded-lg border border-line-strong bg-surface text-center text-xl tracking-widest focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-text-muted">
                Cash collected (₹) — expected {formatPaise(totalPaise)}
              </span>
              <input
                type="number"
                name="cash_collected_rupees"
                step="0.01"
                min={0}
                defaultValue={(totalPaise / 100).toFixed(2)}
                className="h-10 w-full rounded-lg border border-line-strong bg-surface px-3 focus:border-ink focus:outline-none"
              />
            </label>
            <SubmitButton className="w-full" pendingLabel="Confirming…">
              Confirm delivery
            </SubmitButton>
            {confirmState?.message && (
              <Notice tone={confirmState.ok ? "success" : "danger"}>{confirmState.message}</Notice>
            )}
          </form>
        </CardBody>
      </Card>

      {!showReport ? (
        <button
          type="button"
          onClick={() => setShowReport(true)}
          className="w-full text-center text-sm font-medium text-danger"
        >
          Can&apos;t deliver this one?
        </button>
      ) : (
        <Card>
          <CardBody className="space-y-3">
            <p className="text-sm font-medium text-text-strong">Report a problem</p>
            <form action={reportAction} className="space-y-3 text-sm">
              <input type="hidden" name="order_id" value={orderId} />
              <textarea
                name="reason"
                required
                rows={3}
                placeholder="Customer unreachable, address wrong, refused delivery…"
                className="w-full rounded-lg border border-line-strong bg-surface p-3 text-sm focus:border-ink focus:outline-none"
              />
              <SubmitButton variant="danger" className="w-full" pendingLabel="Reporting…">
                Report failed delivery
              </SubmitButton>
              {reportState?.message && (
                <Notice tone={reportState.ok ? "success" : "danger"}>{reportState.message}</Notice>
              )}
            </form>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
