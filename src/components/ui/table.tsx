import * as React from "react";

import { cn } from "@/lib/utils";

// Compact table primitives for dense admin data. Horizontal scroll is kept on the
// wrapper so narrow screens scroll the table rather than squashing columns.
export function TableWrap({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("w-full overflow-x-auto", className)} {...props} />;
}

export function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <table
      className={cn("w-full border-collapse text-left text-sm", className)}
      {...props}
    />
  );
}

export function THead({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      className={cn("border-b border-line bg-surface-muted", className)}
      {...props}
    />
  );
}

export function TH({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-2.5 text-xs font-semibold tracking-wide text-text-muted uppercase",
        className,
      )}
      {...props}
    />
  );
}

export function TBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody className={cn("divide-y divide-line", className)} {...props} />;
}

export function TR({ className, ...props }: React.ComponentProps<"tr">) {
  return <tr className={cn("hover:bg-surface-muted/60", className)} {...props} />;
}

export function TD({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td className={cn("px-4 py-2.5 align-middle text-text-strong", className)} {...props} />
  );
}

// Right-aligned, tabular figures: for money and weight columns.
export function TDNum({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      className={cn("numeric px-4 py-2.5 text-right align-middle text-text-strong", className)}
      {...props}
    />
  );
}

export function THNum({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-2.5 text-right text-xs font-semibold tracking-wide text-text-muted uppercase",
        className,
      )}
      {...props}
    />
  );
}
