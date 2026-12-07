import type { Metadata } from "next";
import Link from "next/link";

import AuthShell from "@/components/auth/AuthShell";
import { RequestResetForm } from "@/components/auth/PasswordForms";

export const metadata: Metadata = {
  title: "Reset your password",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      description="We'll email you a link to set a new one."
    >
      <RequestResetForm />

      <p className="mt-4 border-t border-line pt-4 text-center text-xs text-text-muted">
        <Link href="/login" className="underline hover:text-text-strong">
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}
