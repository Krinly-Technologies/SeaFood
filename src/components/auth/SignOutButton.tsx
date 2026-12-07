"use client";

import { useTransition } from "react";
import { LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";

export default function SignOutButton({
  variant = "secondary",
  size = "sm",
  withLabel = true,
}: {
  variant?: "secondary" | "ghost";
  size?: "sm" | "md";
  withLabel?: boolean;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={pending}
      onClick={() => startTransition(() => signOut())}
      aria-label={withLabel ? undefined : "Sign out"}
    >
      <LogOut aria-hidden />
      {withLabel && (pending ? "Signing out…" : "Sign out")}
    </Button>
  );
}
