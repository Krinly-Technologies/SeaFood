import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import SignOutButton from "@/components/auth/SignOutButton";
import ShopNav from "@/components/storefront/ShopNav";
import CheckoutFlow from "@/components/storefront/CheckoutFlow";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth/dal";
import { listMyAddresses } from "@/lib/services/storefront";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

const CHECKOUT_LOGIN = "/login?next=/checkout";

const ROLE_LABEL = { admin: "an admin", delivery: "a delivery rider" } as const;

export default async function CheckoutPage() {
  // Login is required only here, at checkout — not to browse or add to cart.
  // Same check requireRole("customer") makes (profiles.role + is_active, read
  // fresh), but a signed-in admin or rider is no longer silently redirected
  // to the home page: that made "Proceed to checkout" look broken to anyone
  // who had used the admin panel or rider app in the same browser. They get
  // an explanation and a one-tap way to switch to a customer account instead.
  // The cart lives in localStorage, so it survives the sign-out.
  const user = await getSessionUser();
  if (!user) redirect(CHECKOUT_LOGIN);

  if (user.role !== "customer") {
    return (
      <>
        <ShopNav />
        <main className="min-h-[70vh] bg-ivory">
          <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
            <h1 className="font-display text-3xl text-ink">Checkout needs a customer account</h1>
            <p className="mt-3 text-sm text-ink/70">
              You&apos;re signed in{user.email ? ` as ${user.email}` : ""}, which is{" "}
              {ROLE_LABEL[user.role]} account. Orders can only be placed from a customer account.
              Sign out and sign in as a customer to continue. Your cart will still be here.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <SignOutButton
                variant="primary"
                size="md"
                label="Sign out and continue as a customer"
                next={CHECKOUT_LOGIN}
              />
              <Button asChild variant="secondary">
                <Link href={user.role === "admin" ? "/admin" : "/rider"}>
                  Back to {user.role === "admin" ? "admin" : "rider app"}
                </Link>
              </Button>
            </div>
          </div>
        </main>
      </>
    );
  }

  const addresses = await listMyAddresses();

  return (
    <>
      <ShopNav />
      <main className="min-h-[70vh] bg-ivory">
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
          <h1 className="font-display text-3xl text-ink">Checkout</h1>
          <p className="mt-1 text-sm text-ink/60">
            Cash on Delivery only — no card details needed.
          </p>
          <div className="mt-6">
            <CheckoutFlow existingAddresses={addresses} />
          </div>
        </div>
      </main>
    </>
  );
}
