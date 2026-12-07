import type { Metadata } from "next";
import Link from "next/link";

import AuthShell from "@/components/auth/AuthShell";
import SignUpForm from "@/components/auth/SignUpForm";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";

export const metadata: Metadata = {
  title: "Create an account",
  robots: { index: false, follow: false },
};

export default function SignUpPage() {
  return (
    <AuthShell title="Create your account" description="Order fresh catch for delivery.">
      <GoogleSignInButton />

      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-line" />
        <span className="text-xs text-text-faint">or</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <SignUpForm />

      <p className="mt-4 border-t border-line pt-4 text-center text-xs text-text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-ink underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
