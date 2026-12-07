import * as React from "react";
import Image from "next/image";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("rounded-xl border border-line bg-surface shadow-xs", className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4",
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return (
    <h2 className={cn("text-sm font-semibold text-text-strong", className)} {...props} />
  );
}

export function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("text-xs text-text-muted", className)} {...props} />;
}

export function CardBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("px-5 py-4", className)} {...props} />;
}

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
  {
    variants: {
      tone: {
        neutral: "bg-surface-sunken text-text-muted",
        success: "bg-success-soft text-success",
        warning: "bg-warning-soft text-warning",
        danger: "bg-danger-soft text-danger",
        accent: "bg-ink/10 text-ink",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export type BadgeProps = React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>;

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-medium tracking-tight text-text-strong">
          {title}
        </h1>
        {description && <p className="text-sm text-text-muted">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}

export function EmptyState({
  title,
  description,
  action,
  illustration,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  /** Path to one of the customer-facing /assets/illustrations/*.webp states. */
  illustration?: string;
}) {
  return (
    <div className="relative flex flex-col items-center gap-2 overflow-hidden px-6 py-12 text-center">
      {/* A faint seafood-motif watermark, never loud enough to compete with
          the title/illustration above it — decorative only, aria-hidden. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[url('/assets/textures/seafood-pattern.webp')] bg-center bg-repeat opacity-[0.05]"
      />
      {illustration && (
        <Image
          src={illustration}
          alt=""
          width={112}
          height={112}
          className="relative mb-1 h-24 w-24 object-contain"
        />
      )}
      <p className="relative text-sm font-medium text-text-strong">{title}</p>
      {description && <p className="relative max-w-sm text-xs text-text-muted">{description}</p>}
      {action && <div className="relative pt-2">{action}</div>}
    </div>
  );
}

// Inline result banner for form submissions.
export function Notice({
  tone,
  children,
}: {
  tone: "success" | "danger" | "warning";
  children: React.ReactNode;
}) {
  const tones = {
    success: "bg-success-soft text-success",
    danger: "bg-danger-soft text-danger",
    warning: "bg-warning-soft text-warning",
  } as const;

  return (
    <p
      // Announced by screen readers when it appears after a submit.
      role="status"
      className={cn("rounded-lg px-3 py-2 text-xs font-medium", tones[tone])}
    >
      {children}
    </p>
  );
}
