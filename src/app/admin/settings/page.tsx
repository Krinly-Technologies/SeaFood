import type { Metadata } from "next";

import { ActionForm } from "@/components/admin/ActionForm";
import TabBar from "@/components/admin/TabBar";
import { StoreHoursRow, StoreProfileForm } from "@/components/admin/delivery-forms";
import { BusinessSettingRow } from "@/components/admin/settings-forms";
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
import { Table, TBody, TD, TH, THead, TR, TableWrap } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/dal";
import { setAccountActive } from "@/lib/actions/settings";
import { DAY_NAMES, formatTimestamp } from "@/lib/format";
import { getStoreLocation, getStoreProfile, listStoreHours } from "@/lib/services/delivery";
import { listAccounts, listAuditEvents, listBusinessSettings } from "@/lib/services/settings";

export const metadata: Metadata = { title: "Settings" };

const TABS = [
  { value: "store", label: "Store" },
  { value: "hours", label: "Opening hours" },
  { value: "accounts", label: "Accounts" },
  { value: "rules", label: "Business rules" },
  { value: "audit", label: "Audit trail" },
] as const;

export default async function SettingsPage({ searchParams }: PageProps<"/admin/settings">) {
  await requireAdmin();

  const { tab } = await searchParams;
  const current = TABS.some((t) => t.value === tab) ? (tab as string) : "store";

  return (
    <>
      <PageHeader
        title="Settings"
        description="Store details, trading hours, accounts and the administrative audit trail."
      />

      <TabBar basePath="/admin/settings" current={current} tabs={TABS} />

      {current === "store" && <StorePanel />}
      {current === "hours" && <HoursPanel />}
      {current === "accounts" && <AccountsPanel />}
      {current === "rules" && <RulesPanel />}
      {current === "audit" && <AuditPanel />}
    </>
  );
}

async function StorePanel() {
  const [profile, location] = await Promise.all([getStoreProfile(), getStoreLocation()]);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Store profile</CardTitle>
          <CardDescription>
            The single fulfilment store. Its coordinates anchor radius-based delivery zones,
            and the preparation figures cap every delivery slot.
          </CardDescription>
        </div>
      </CardHeader>
      <CardBody>
        <StoreProfileForm initial={profile} location={location} />
      </CardBody>
    </Card>
  );
}

async function HoursPanel() {
  const hours = await listStoreHours();
  const byDay = new Map(hours.map((row) => [row.day_of_week, row]));

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Opening hours</CardTitle>
          <CardDescription>
            A delivery slot is only offered on a day the store trades. Times are local
            (Asia/Kolkata).
          </CardDescription>
        </div>
      </CardHeader>

      <div className="divide-y divide-line">
        {DAY_NAMES.map((_, day) => (
          <StoreHoursRow key={day} day={day} initial={byDay.get(day) ?? undefined} />
        ))}
      </div>
    </Card>
  );
}

const ROLE_LABELS = {
  admin: "Admin",
  customer: "Customer",
  delivery: "Delivery",
} as const;

async function AccountsPanel() {
  const accounts = await listAccounts();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Accounts</CardTitle>
            <CardDescription>
              {accounts.length} account{accounts.length === 1 ? "" : "s"}. Deactivating an
              account ends its access immediately, including any session already signed in.
            </CardDescription>
          </div>
        </CardHeader>

        {accounts.length === 0 ? (
          <EmptyState title="No accounts yet" />
        ) : (
          <>
            {/* Narrow viewports: a card list, not a horizontally-scrolling table. */}
            <div className="space-y-2 p-3 sm:hidden">
              {accounts.map((account) => (
                <div key={account.id} className="rounded-xl border border-line bg-surface p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-text-strong">
                        {account.full_name ?? (
                          <span className="text-text-faint">Unnamed</span>
                        )}
                      </p>
                      <p className="numeric text-xs text-text-faint">{account.phone ?? "—"}</p>
                    </div>
                    <Badge tone={account.role === "admin" ? "accent" : "neutral"}>
                      {ROLE_LABELS[account.role]}
                    </Badge>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <Badge tone={account.is_active ? "success" : "danger"}>
                      {account.is_active ? "Active" : "Deactivated"}
                    </Badge>
                    <ActionForm
                      action={setAccountActive}
                      fields={{
                        profile_id: account.id,
                        is_active: account.is_active ? "false" : "true",
                      }}
                      confirm={
                        account.is_active
                          ? "Deactivate this account? They will be signed out and unable to log in."
                          : undefined
                      }
                    >
                      {account.is_active ? "Deactivate" : "Reactivate"}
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
                    <TH>Name</TH>
                    <TH>Role</TH>
                    <TH>Phone</TH>
                    <TH>Status</TH>
                    <TH>Created</TH>
                    <TH>
                      <span className="sr-only">Actions</span>
                    </TH>
                  </TR>
                </THead>
                <TBody>
                  {accounts.map((account) => (
                    <TR key={account.id}>
                      <TD className="font-medium">
                        {account.full_name ?? (
                          <span className="text-text-faint">Unnamed</span>
                        )}
                      </TD>
                      <TD>
                        <Badge tone={account.role === "admin" ? "accent" : "neutral"}>
                          {ROLE_LABELS[account.role]}
                        </Badge>
                      </TD>
                      <TD className="numeric text-text-muted">{account.phone ?? "—"}</TD>
                      <TD>
                        <Badge tone={account.is_active ? "success" : "danger"}>
                          {account.is_active ? "Active" : "Deactivated"}
                        </Badge>
                      </TD>
                      <TD className="text-xs text-text-muted">
                        {formatTimestamp(account.created_at)}
                      </TD>
                      <TD className="text-right">
                        <ActionForm
                          action={setAccountActive}
                          fields={{
                            profile_id: account.id,
                            is_active: account.is_active ? "false" : "true",
                          }}
                          confirm={
                            account.is_active
                              ? "Deactivate this account? They will be signed out and unable to log in."
                              : undefined
                          }
                        >
                          {account.is_active ? "Deactivate" : "Reactivate"}
                        </ActionForm>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          </>
        )}
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Creating privileged accounts</CardTitle>
            <CardDescription>
              Admin and delivery logins are never self-registered, and roles cannot be changed
              from this screen.
            </CardDescription>
          </div>
        </CardHeader>
        <CardBody className="space-y-2 text-sm text-text-muted">
          <p>
            Provision one from the server, where the service-role key lives:
          </p>
          <pre className="overflow-x-auto rounded-lg bg-surface-sunken px-3 py-2 font-mono text-xs text-text-strong">
            npm run provision -- --role admin --email ops@example.com
          </pre>
          <p>
            A rider also needs a row on the Delivery → Riders tab before they can be assigned
            work.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}

async function RulesPanel() {
  const settings = await listBusinessSettings();

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Business rules</CardTitle>
          <CardDescription>
            Values the checkout and slot engine read at runtime. Keys are fixed by migration;
            only the values are editable.
          </CardDescription>
        </div>
      </CardHeader>

      {settings.length === 0 ? (
        <EmptyState title="No settings configured" />
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <TR>
                <TH>Key</TH>
                <TH>Purpose</TH>
                <TH>Value</TH>
                <TH>Updated</TH>
              </TR>
            </THead>
            <TBody>
              {settings.map((setting) => (
                <TR key={setting.key}>
                  <TD className="font-mono text-xs">{setting.key}</TD>
                  <TD className="max-w-xs text-xs text-text-muted">
                    {setting.description ?? "—"}
                  </TD>
                  <TD>
                    <BusinessSettingRow
                      settingKey={setting.key}
                      value={
                        typeof setting.value === "string"
                          ? setting.value
                          : JSON.stringify(setting.value)
                      }
                    />
                  </TD>
                  <TD className="text-xs text-text-muted">
                    {formatTimestamp(setting.updated_at)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}
    </Card>
  );
}

async function AuditPanel() {
  const events = await listAuditEvents(50);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Audit trail</CardTitle>
          <CardDescription>
            The 50 most recent recorded administrative changes. Written by database triggers, so
            a change made outside this interface is captured too.
          </CardDescription>
        </div>
      </CardHeader>

      {events.length === 0 ? (
        <EmptyState
          title="Nothing recorded yet"
          description="Price changes, zone edits and settings updates will appear here."
        />
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <TR>
                <TH>When</TH>
                <TH>Actor</TH>
                <TH>Action</TH>
                <TH>Entity</TH>
              </TR>
            </THead>
            <TBody>
              {events.map((event) => (
                <TR key={event.id}>
                  <TD className="text-xs whitespace-nowrap text-text-muted">
                    {formatTimestamp(event.created_at)}
                  </TD>
                  <TD className="text-sm">
                    {event.profiles?.full_name ?? (
                      <span className="text-text-faint">System</span>
                    )}
                  </TD>
                  <TD className="font-mono text-xs">{event.action}</TD>
                  <TD className="text-xs text-text-muted">
                    {event.entity_type}
                    {event.entity_id && (
                      <span className="text-text-faint"> · {event.entity_id}</span>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}
    </Card>
  );
}
