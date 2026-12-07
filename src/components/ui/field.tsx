import * as React from "react";

import { cn } from "@/lib/utils";

const controlStyles =
  "w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-text-strong " +
  "placeholder:text-text-faint focus-visible:border-ink focus-visible:outline-2 " +
  "focus-visible:outline-offset-0 focus-visible:outline-ink/20 disabled:bg-surface-muted " +
  "disabled:text-text-muted aria-[invalid=true]:border-danger";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(controlStyles, "h-10", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(controlStyles, "min-h-20 resize-y", className)} {...props} />;
}

// Native select on purpose: it is accessible out of the box, keyboard-complete,
// and renders correctly on mobile without extra JavaScript.
export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn(controlStyles, "h-10 pr-8", className)} {...props} />;
}

export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      className={cn("block text-sm font-medium text-text-strong", className)}
      {...props}
    />
  );
}

type FieldProps = {
  label: string;
  htmlFor: string;
  hint?: string;
  errors?: string[];
  required?: boolean;
  className?: string;
  children: React.ReactNode;
};

// Wraps a control with its label, hint and validation errors, and wires up
// aria-describedby so screen readers announce both.
export function Field({
  label,
  htmlFor,
  hint,
  errors,
  required,
  className,
  children,
}: FieldProps) {
  const hintId = hint ? `${htmlFor}-hint` : undefined;
  const errorId = errors?.length ? `${htmlFor}-error` : undefined;

  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {required && (
          <span className="ml-0.5 text-danger" aria-hidden>
            *
          </span>
        )}
      </Label>

      {React.isValidElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>(
        children,
      )
        ? React.cloneElement(children, {
            id: htmlFor,
            "aria-describedby": [hintId, errorId].filter(Boolean).join(" ") || undefined,
            "aria-invalid": errors?.length ? true : undefined,
          })
        : children}

      {hint && (
        <p id={hintId} className="text-xs text-text-muted">
          {hint}
        </p>
      )}

      {errors?.length ? (
        <p id={errorId} className="text-xs font-medium text-danger">
          {errors.join(" ")}
        </p>
      ) : null}
    </div>
  );
}
