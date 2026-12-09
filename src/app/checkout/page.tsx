import type { Metadata } from "next";

import ShopNav from "@/components/storefront/ShopNav";
import CheckoutFlow from "@/components/storefront/CheckoutFlow";
import { requireRole } from "@/lib/auth/dal";
import { listMyAddresses } from "@/lib/services/storefront";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

export default async function CheckoutPage() {
  // Login is required only here, at checkout — not to browse or add to cart.
  // Passing loginPath with ?next=/checkout so a guest who signs in lands back
  // here instead of on their account home.
  await requireRole("customer", "/login?next=/checkout");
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
