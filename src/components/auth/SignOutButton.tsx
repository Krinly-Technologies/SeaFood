"use client";

import { useTransition } from "react";
import { LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";

export default function SignOutButton({
  variant = "secondary",
  size = "sm",
  withLabel = true,
  label = "Sign out",
  next,
}: {
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
  withLabel?: boolean;
  label?: string;
  /** Where to go after signing out (a same-site path). Defaults to the home page. */
  next?: string;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={pending}
      onClick={() => startTransition(() => signOut(next))}
      aria-label={withLabel ? undefined : "Sign out"}
    >
      <LogOut aria-hidden />
      {withLabel && (pending ? "Signing out…" : label)}
    </Button>
  );
}
