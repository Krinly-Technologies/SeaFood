import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";

import RiderTrackingMap from "@/components/tracking/RiderTrackingMap";
import { Card, CardBody, PageHeader } from "@/components/ui/surfaces";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Track rider" };

export default async function AdminTrackRiderPage({
  params,
}: PageProps<"/admin/dispatch/track/[riderId]">) {
  await requireAdmin();
  const { riderId } = await params;

  const supabase = await createClient();
  const { data: rider } = await supabase
    .from("delivery_personnel")
    .select("code, vehicle_number")
    .eq("profile_id", riderId)
    .maybeSingle();

  if (!rider) notFound();

  return (
    <div className="space-y-6">
      <Link href="/admin/dispatch" className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text-strong">
        <ArrowLeft className="size-4" /> Dispatch
      </Link>

      <PageHeader title={`Tracking ${rider.code}`} description={rider.vehicle_number ?? undefined} />

      <Card>
        <CardBody>
          <RiderTrackingMap riderProfileId={riderId} />
        </CardBody>
      </Card>
    </div>
  );
}
