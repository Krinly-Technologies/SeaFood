import Link from "next/link";

import { cn } from "@/lib/utils";

// URL-driven tabs. Each panel stays a server-rendered page, so there is no client
// state to keep in sync and every view is linkable and refresh-safe.
export default function TabBar({
  basePath,
  current,
  tabs,
}: {
  basePath: string;
  current: string;
  tabs: ReadonlyArray<{ value: string; label: string; count?: number }>;
}) {
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-line" aria-label="Sections">
      {tabs.map((tab) => {
        const active = tab.value === current;
        return (
          <Link
            key={tab.value}
            href={`${basePath}?tab=${tab.value}`}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors",
              active
                ? "border-ink font-medium text-ink"
                : "border-transparent text-text-muted hover:border-line-strong hover:text-text-strong",
            )}
          >
            {tab.label}
            {typeof tab.count === "number" && (
              <span className="numeric rounded-full bg-surface-sunken px-1.5 text-xs text-text-muted">
                {tab.count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
