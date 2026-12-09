import type { Metadata } from "next";
import Link from "next/link";

import SignOutButton from "@/components/auth/SignOutButton";
import MobileBottomNav from "@/components/storefront/MobileBottomNav";
import ShopNav from "@/components/storefront/ShopNav";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  PageHeader,
} from "@/components/ui/surfaces";
import { requireUser } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "Your account",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  const user = await requireUser();

  return (
    <>
      <ShopNav />
      <main className="mx-auto max-w-3xl space-y-6 px-5 py-12 pb-28 lg:pb-12">
        <PageHeader
          title={user.fullName ? `Hello, ${user.fullName}` : "Your account"}
          description={user.email ?? undefined}
          actions={<SignOutButton />}
        />

        <Card>
          <CardHeader>
            <CardTitle>Orders</CardTitle>
          </CardHeader>
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-text-muted">
              Track, reorder, or cancel a recent order.
            </p>
            <Button asChild size="sm">
              <Link href="/account/orders">View your orders</Link>
            </Button>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-1 text-sm">
            <p className="font-medium text-text-strong">Contact details</p>
            <p className="text-text-muted">
              Phone:{" "}
              {user.phone ?? (
                <span className="text-text-faint">not added yet</span>
              )}
            </p>
            <p className="pt-2">
              <Link
                href="/account/password"
                className="text-xs text-ink underline"
              >
                Change your password
              </Link>
            </p>
          </CardBody>
        </Card>
      </main>
      <MobileBottomNav />
    </>
  );
}
