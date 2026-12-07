import type { Metadata } from "next";

import AuthShell from "@/components/auth/AuthShell";
import SignInForm from "@/components/auth/SignInForm";
import { signInAsRider } from "@/lib/auth/actions";

export const metadata: Metadata = {
  title: "Delivery sign in",
  robots: { index: false, follow: false },
};

export default async function RiderLoginPage({ searchParams }: PageProps<"/rider/login">) {
  const { next } = await searchParams;

  return (
    <AuthShell title="Delivery partner" description="Sign in to see your deliveries.">
      <SignInForm
        action={signInAsRider}
        next={typeof next === "string" ? next : undefined}
        footer={
          <p className="border-t border-line pt-4 text-center text-xs text-text-faint">
            Delivery accounts are created by the store.
          </p>
        }
      />
    </AuthShell>
  );
}
