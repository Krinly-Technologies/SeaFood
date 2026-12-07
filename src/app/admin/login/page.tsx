import type { Metadata } from "next";

import AuthShell from "@/components/auth/AuthShell";
import SignInForm from "@/components/auth/SignInForm";
import { signInAsAdmin } from "@/lib/auth/actions";

export const metadata: Metadata = {
  title: "Admin sign in",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({ searchParams }: PageProps<"/admin/login">) {
  const { next } = await searchParams;

  return (
    <AuthShell
      title="Store admin"
      description="Sign in to manage the catalogue, stock and deliveries."
    >
      <SignInForm
        action={signInAsAdmin}
        next={typeof next === "string" ? next : undefined}
        footer={
          <p className="border-t border-line pt-4 text-center text-xs text-text-faint">
            Admin accounts are created by the store. There is no public registration.
          </p>
        }
      />
    </AuthShell>
  );
}
