"use client";

import { useActionState } from "react";

import { SubmitButton } from "@/components/admin/ActionForm";
import { adminConfirmSettlementAction, adminCreateSettlementAction } from "@/lib/actions/dispatch";

export function CreateSettlementButton({ riderProfileId }: { riderProfileId: string }) {
  const [, formAction] = useActionState(adminCreateSettlementAction, undefined);
  return (
    <form action={formAction}>
      <input type="hidden" name="rider_profile_id" value={riderProfileId} />
      <SubmitButton size="sm" variant="secondary">
        Create settlement
      </SubmitButton>
    </form>
  );
}

export function ConfirmSettlementButton({ settlementId }: { settlementId: string }) {
  const [, formAction] = useActionState(adminConfirmSettlementAction, undefined);
  return (
    <form action={formAction}>
      <input type="hidden" name="settlement_id" value={settlementId} />
      <SubmitButton size="sm" variant="primary">
        Confirm handover
      </SubmitButton>
    </form>
  );
}
