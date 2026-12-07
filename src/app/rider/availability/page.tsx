import type { Metadata } from "next";

import RiderAvailabilityForm from "@/components/rider/RiderAvailabilityForm";
import { Card, CardBody, EmptyState, PageHeader } from "@/components/ui/surfaces";
import { requireRole } from "@/lib/auth/dal";
import { formatBusinessDate, businessToday } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { getMyRiderRecord } from "@/lib/services/rider";

export const metadata: Metadata = {
  title: "Availability",
  robots: { index: false, follow: false },
};

export default async function RiderAvailabilityPage() {
  const user = await requireRole("delivery");
  const supabase = await createClient();
  const rider = await getMyRiderRecord(user.id);

  const { data: upcoming } = await supabase
    .from("rider_availability")
    .select("available_date, is_available, slot_order_capacity, note")
    .eq("rider_profile_id", user.id)
    .gte("available_date", businessToday())
    .order("available_date");

  return (
    <div className="space-y-4">
      <PageHeader title="Availability" description="Tell the store which days you're on the road." />

      <Card>
        <CardBody>
          <RiderAvailabilityForm defaultCapacity={rider?.slot_order_capacity ?? null} />
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-2">
          <p className="text-xs font-medium text-text-muted">Upcoming</p>
          {!upcoming || upcoming.length === 0 ? (
            <EmptyState title="No overrides set" description="You're assumed available every day until you say otherwise." />
          ) : (
            upcoming.map((row) => (
              <div key={row.available_date} className="flex items-center justify-between text-sm">
                <span className="text-text-strong">{formatBusinessDate(row.available_date)}</span>
                <span className={row.is_available ? "text-success" : "text-danger"}>
                  {row.is_available ? `Available (cap ${row.slot_order_capacity ?? "default"})` : "Unavailable"}
                </span>
              </div>
            ))
          )}
        </CardBody>
      </Card>
    </div>
  );
}
