import type { Metadata } from "next";

import AuthShell from "@/components/auth/AuthShell";
import { UpdatePasswordForm } from "@/components/auth/PasswordForms";
import { requireUser } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "Set a new password",
  robots: { index: false, follow: false },
};

export default async function UpdatePasswordPage() {
  // Reached either from a recovery link (which established a session via
  // /auth/confirm) or from a signed-in account.
  await requireUser();

  return (
    <AuthShell title="Set a new password">
      <UpdatePasswordForm />
    </AuthShell>
  );
}
