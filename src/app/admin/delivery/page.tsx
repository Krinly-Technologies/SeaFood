import type { Metadata } from "next";

import TabBar from "@/components/admin/TabBar";
import { ActionForm } from "@/components/admin/ActionForm";
import { StatusBadge } from "@/components/admin/StatTile";
import {
  ClosureForm,
  RiderForm,
  SlotCapacityForm,
  SlotTemplateForm,
  ZoneForm,
} from "@/components/admin/delivery-forms";
import {
  Badge,
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
} from "@/components/ui/surfaces";
import { Table, TBody, TD, TDNum, TH, THNum, THead, TR, TableWrap } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/dal";
import { removeClosure, setRiderAvailability, setSlotBlocked } from "@/lib/actions/delivery";
import {
  listClosures,
  listRiderCandidates,
  listRiders,
  listSlotTemplates,
  listUpcomingSlots,
  listZones,
} from "@/lib/services/delivery";
import {
  businessToday,
  formatBusinessDate,
  formatDays,
  formatPaiseShort,
  formatSlotWindow,
} from "@/lib/format";

export const metadata: Metadata = { title: "Delivery" };

const TABS = [
  { value: "zones", label: "Zones" },
  { value: "templates", label: "Slot templates" },
  { value: "slots", label: "Upcoming slots" },
  { value: "riders", label: "Riders" },
  { value: "calendar", label: "Closures" },
] as const;

export default async function DeliveryPage({ searchParams }: PageProps<"/admin/delivery">) {
  await requireAdmin();

  const { tab } = await searchParams;
  const current = TABS.some((t) => t.value === tab) ? (tab as string) : "zones";

  return (
    <>
      <PageHeader
        title="Delivery"
        description="Serviceable areas, delivery windows, capacity and riders."
      />

      <TabBar basePath="/admin/delivery" current={current} tabs={TABS} />

      {current === "zones" && <ZonesPanel />}
      {current === "templates" && <TemplatesPanel />}
      {current === "slots" && <SlotsPanel />}
      {current === "riders" && <RidersPanel />}
      {current === "calendar" && <ClosuresPanel />}
    </>
  );
}

async function ZonesPanel() {
  const zones = await listZones();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Delivery zones</CardTitle>
            <CardDescription>
              A zone&apos;s optional per-slot ceiling limits its own share of a slot. It
              does not reserve rider capacity away from other zones.
            </CardDescription>
          </div>
        </CardHeader>

        {zones.length > 0 ? (
          <div className="divide-y divide-line">
            {zones.map((zone) => (
              <details key={zone.id} className="group">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-text-strong">{zone.name}</span>
                    <Badge tone="neutral">
                      {zone.shape === "polygon"
                        ? "Boundary"
                        : zone.shape === "radius"
                          ? `${(zone.radius_m ?? 0) / 1000} km radius`
                          : "No area set"}
                    </Badge>
                    <span className="text-xs text-text-muted">
                      Fee {formatPaiseShort(zone.delivery_fee_paise)} · Min{" "}
                      {formatPaiseShort(zone.min_order_paise)}
                      {zone.max_orders_per_slot
                        ? ` · Max ${zone.max_orders_per_slot}/slot`
                        : ""}
                    </span>
                    {!zone.is_active && <Badge tone="danger">Inactive</Badge>}
                  </span>
                  <span className="text-xs text-text-faint group-open:hidden">Edit</span>
                  <span className="hidden text-xs text-text-faint group-open:inline">Close</span>
                </summary>
                <div className="border-t border-line bg-surface-muted px-5 py-4">
                  <ZoneForm initial={zone} />
                </div>
              </details>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No delivery zones yet"
            description="Without a zone, nothing can be delivered — checkout needs one."
          />
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Add a zone</CardTitle>
        </CardHeader>
        <CardBody>
          <ZoneForm />
        </CardBody>
      </Card>
    </div>
  );
}

async function TemplatesPanel() {
  const templates = await listSlotTemplates();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Recurring delivery windows</CardTitle>
            <CardDescription>
              Dated slots are generated from these as customers browse. Editing a
              template does not change slots that already exist.
            </CardDescription>
          </div>
        </CardHeader>

        {templates.length > 0 ? (
          <div className="divide-y divide-line">
            {templates.map((template) => (
              <details key={template.id} className="group">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-text-strong">
                      {formatSlotWindow(template.start_time, template.end_time)}
                    </span>
                    <span className="text-xs text-text-muted">
                      {template.name} · {formatDays(template.days_of_week)} ·{" "}
                      {template.capacity_orders} orders · closes{" "}
                      {template.cutoff_minutes_before_start} min before
                    </span>
                    {!template.is_active && <Badge tone="danger">Inactive</Badge>}
                  </span>
                  <span className="text-xs text-text-faint group-open:hidden">Edit</span>
                  <span className="hidden text-xs text-text-faint group-open:inline">Close</span>
                </summary>
                <div className="border-t border-line bg-surface-muted px-5 py-4">
                  <SlotTemplateForm initial={template} />
                </div>
              </details>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No slot templates yet"
            description="Add at least one window, e.g. 7 AM – 9 AM."
          />
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Add a window</CardTitle>
        </CardHeader>
        <CardBody>
          <SlotTemplateForm />
        </CardBody>
      </Card>
    </div>
  );
}

async function SlotsPanel() {
  const slots = await listUpcomingSlots(10);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Upcoming slots</CardTitle>
          <CardDescription>
            Capacity shown is the effective figure — the lowest of the slot&apos;s own
            limit, the rider pool for that day, and what the shop can prepare.
          </CardDescription>
        </div>
      </CardHeader>

      {slots.length > 0 ? (
        <>
          {/* Narrow viewports: a card list, not a horizontally-scrolling table. */}
          <div className="space-y-2 p-3 sm:hidden">
            {slots.map((slot) => (
              <div key={slot.slot_id} className="space-y-2 rounded-xl border border-line bg-surface p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-text-strong">
                      {formatBusinessDate(slot.slot_date)}
                    </p>
                    <p className="text-text-muted">
                      {formatSlotWindow(slot.start_time, slot.end_time)}
                    </p>
                  </div>
                  {slot.is_bookable ? (
                    <StatusBadge tone="ok" label="Open" />
                  ) : (
                    <StatusBadge tone="warn" label={slot.unavailable_reason ?? "Closed"} />
                  )}
                </div>
                <p className="numeric text-text-muted">
                  {slot.committed} / {slot.capacity} committed
                </p>
                <SlotCapacityForm slotId={slot.slot_id} capacity={slot.capacity} />
                <ActionForm
                  action={setSlotBlocked}
                  fields={{
                    slot_id: slot.slot_id,
                    blocked: String(slot.unavailable_reason !== "Slot blocked"),
                    reason: "Blocked by admin",
                  }}
                  variant="ghost"
                >
                  {slot.unavailable_reason === "Slot blocked" ? "Unblock" : "Block"}
                </ActionForm>
              </div>
            ))}
          </div>

          {/* Wider viewports: the dense table. */}
          <TableWrap className="hidden sm:block">
            <Table>
              <THead>
                <TR>
                  <TH>Date</TH>
                  <TH>Window</TH>
                  <THNum>Committed</THNum>
                  <THNum>Capacity</THNum>
                  <TH>State</TH>
                  <TH>Override capacity</TH>
                  <TH aria-label="Actions" />
                </TR>
              </THead>
              <TBody>
                {slots.map((slot) => (
                  <TR key={slot.slot_id}>
                    <TD className="whitespace-nowrap text-text-muted">
                      {formatBusinessDate(slot.slot_date)}
                    </TD>
                    <TD className="whitespace-nowrap font-medium">
                      {formatSlotWindow(slot.start_time, slot.end_time)}
                    </TD>
                    <TDNum>{slot.committed}</TDNum>
                    <TDNum>{slot.capacity}</TDNum>
                    <TD>
                      {slot.is_bookable ? (
                        <StatusBadge tone="ok" label="Open" />
                      ) : (
                        <StatusBadge tone="warn" label={slot.unavailable_reason ?? "Closed"} />
                      )}
                    </TD>
                    <TD>
                      <SlotCapacityForm slotId={slot.slot_id} capacity={slot.capacity} />
                    </TD>
                    <TD>
                      <ActionForm
                        action={setSlotBlocked}
                        fields={{
                          slot_id: slot.slot_id,
                          blocked: String(slot.unavailable_reason !== "Slot blocked"),
                          reason: "Blocked by admin",
                        }}
                        variant="ghost"
                      >
                        {slot.unavailable_reason === "Slot blocked" ? "Unblock" : "Block"}
                      </ActionForm>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </>
      ) : (
        <EmptyState
          title="No slots in the booking window"
          description="Check the slot templates, opening hours and closures."
        />
      )}
    </Card>
  );
}

async function RidersPanel() {
  const [riders, candidates] = await Promise.all([listRiders(), listRiderCandidates()]);
  const today = businessToday();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Delivery riders</CardTitle>
            <CardDescription>
              Each rider&apos;s orders-per-slot adds up to the store-wide capacity for a
              slot. Marking someone off today lowers it immediately.
            </CardDescription>
          </div>
        </CardHeader>

        {riders.length > 0 ? (
          <div className="divide-y divide-line">
            {riders.map((rider) => (
              <div key={rider.profile_id} className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-text-strong">
                      {rider.profiles?.full_name ?? rider.code}
                    </span>
                    <code className="rounded bg-surface-sunken px-1.5 py-0.5 text-xs text-text-muted">
                      {rider.code}
                    </code>
                    <span className="text-xs text-text-muted">
                      {rider.slot_order_capacity} orders/slot
                      {rider.vehicle_number ? ` · ${rider.vehicle_number}` : ""}
                    </span>
                    {rider.is_active ? (
                      <StatusBadge tone="ok" label="Active" />
                    ) : (
                      <StatusBadge tone="alert" label="Deactivated" />
                    )}
                  </span>

                  <div className="flex items-center gap-2">
                    <ActionForm
                      action={setRiderAvailability}
                      fields={{
                        rider_profile_id: rider.profile_id,
                        available_date: today,
                        is_available: "false",
                      }}
                      variant="ghost"
                    >
                      Mark off today
                    </ActionForm>
                    <ActionForm
                      action={setRiderAvailability}
                      fields={{
                        rider_profile_id: rider.profile_id,
                        available_date: today,
                        is_available: "true",
                      }}
                      variant="ghost"
                    >
                      Mark on today
                    </ActionForm>
                  </div>
                </div>

                <details className="group">
                  <summary className="cursor-pointer text-xs text-text-faint">
                    Edit rider
                  </summary>
                  <div className="pt-3">
                    <RiderForm
                      accounts={candidates}
                      initial={{
                        profile_id: rider.profile_id,
                        code: rider.code,
                        vehicle_number: rider.vehicle_number,
                        slot_order_capacity: rider.slot_order_capacity,
                        is_active: rider.is_active,
                      }}
                    />
                  </div>
                </details>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No riders yet"
            description="Without an active rider, every slot's capacity is zero."
          />
        )}
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Add a rider</CardTitle>
            <CardDescription>
              The login is created server-side first — there is no public rider
              registration.
            </CardDescription>
          </div>
        </CardHeader>
        <CardBody>
          {candidates.length > 0 ? (
            <RiderForm accounts={candidates} />
          ) : (
            <div className="space-y-2 text-sm text-text-muted">
              <p>Every delivery account already has a rider record.</p>
              <p className="text-xs">
                Create another login with{" "}
                <code className="rounded bg-surface-sunken px-1.5 py-0.5 text-xs">
                  npm run provision -- --role delivery --email rider2@example.com --name
                  &quot;Rider Two&quot; --code RIDER2
                </code>
              </p>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

async function ClosuresPanel() {
  const closures = await listClosures();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Holidays and closures</CardTitle>
            <CardDescription>
              No slots are offered on these dates. Weekly days off belong in Settings ·
              Opening hours.
            </CardDescription>
          </div>
        </CardHeader>

        {closures.length > 0 ? (
          <TableWrap>
            <Table>
              <THead>
                <TR>
                  <TH>Date</TH>
                  <TH>Reason</TH>
                  <TH aria-label="Actions" />
                </TR>
              </THead>
              <TBody>
                {closures.map((closure) => (
                  <TR key={closure.closure_date}>
                    <TD className="font-medium">{formatBusinessDate(closure.closure_date)}</TD>
                    <TD className="text-text-muted">{closure.reason ?? "—"}</TD>
                    <TD>
                      <ActionForm
                        action={removeClosure}
                        fields={{ closure_date: closure.closure_date }}
                        variant="ghost"
                      >
                        Remove
                      </ActionForm>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        ) : (
          <EmptyState title="No upcoming closures" />
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Add a closure</CardTitle>
        </CardHeader>
        <CardBody>
          <ClosureForm />
        </CardBody>
      </Card>
    </div>
  );
}
