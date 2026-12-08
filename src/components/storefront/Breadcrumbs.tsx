import Link from "next/link";
import { ChevronRight } from "lucide-react";

// Visible breadcrumb trail. Pair with lib/seo.ts's breadcrumbJsonLd(), built
// from the same items, for the structured-data equivalent — kept as two
// calls rather than one component so a page can render the JSON-LD in the
// head/body without duplicating this nav visually.
export default function Breadcrumbs({
  items,
  theme = "light",
}: {
  items: { name: string; href: string }[];
  theme?: "light" | "navy";
}) {
  const navy = theme === "navy";

  return (
    <nav aria-label="Breadcrumb" className="mb-4">
      <ol className="flex flex-wrap items-center gap-1 text-sm">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={item.href} className="flex items-center gap-1">
              {index > 0 && (
                <ChevronRight
                  className={`size-3.5 ${navy ? "text-navy-muted" : "text-ink/30"}`}
                  aria-hidden
                />
              )}
              {isLast ? (
                <span
                  aria-current="page"
                  className={navy ? "text-navy-ivory" : "text-ink"}
                >
                  {item.name}
                </span>
              ) : (
                <Link
                  href={item.href}
                  className={
                    navy
                      ? "text-navy-muted hover:text-navy-ivory"
                      : "text-ink/60 hover:text-ink"
                  }
                >
                  {item.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
