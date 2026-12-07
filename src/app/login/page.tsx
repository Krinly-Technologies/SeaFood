import type { Metadata } from "next";
import Link from "next/link";

import AuthShell from "@/components/auth/AuthShell";
import SignInForm from "@/components/auth/SignInForm";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";
import { signInAsCustomer } from "@/lib/auth/actions";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

const ERROR_MESSAGES: Record<string, string> = {
  missing_code: "That sign-in link was incomplete. Please try again.",
  exchange_failed: "We could not complete that sign-in. Please try again.",
  account_inactive: "This account has been deactivated. Contact the store for help.",
  invalid_link: "That link is not valid.",
  link_expired: "That link has expired. Request a new one.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  const errorMessage = typeof error === "string" ? ERROR_MESSAGES[error] : undefined;

  return (
    <AuthShell title="Welcome back" description="Sign in to order the day's catch.">
      {errorMessage && (
        <p
          role="status"
          className="mb-4 rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
        >
          {errorMessage}
        </p>
      )}

      <GoogleSignInButton next={typeof next === "string" ? next : undefined} />

      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-line" />
        <span className="text-xs text-text-faint">or</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <SignInForm
        action={signInAsCustomer}
        next={typeof next === "string" ? next : undefined}
        footer={
          <p className="border-t border-line pt-4 text-center text-xs text-text-muted">
            New here?{" "}
            <Link href="/signup" className="font-medium text-ink underline">
              Create an account
            </Link>
          </p>
        }
      />
    </AuthShell>
  );
}
