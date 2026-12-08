"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, Home, LayoutGrid, Search, ShoppingBag } from "lucide-react";

import { CartDrawer } from "@/components/storefront/CartDrawer";
import { useCartStore, cartItemCount } from "@/lib/cart/store";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/shop", label: "Categories", icon: LayoutGrid },
  // `?focus=search` autofocuses the search field server-side (shop/page.tsx
  // reads it), and the `#search` hash scrolls the hero into view. A hash-only
  // change never updates usePathname(), so this tab is deliberately never
  // marked "active" below — it's a jump-action, not a persistent section.
  { href: "/shop?focus=search#search", label: "Search", icon: Search },
  { href: "/account/orders", label: "Orders", icon: ClipboardList },
] as const;

// Fixed bottom tab bar for the customer-facing app. Desktop keeps the regular
// header nav (lg:hidden here); pages that render this need pb-20 lg:pb-0 so
// content clears it.
export default function MobileBottomNav({
  theme = "light",
}: {
  /** "navy" is opt-in, used only on /shop — see CLAUDE.md on preserving the marketing site. */
  theme?: "light" | "navy";
} = {}) {
  const pathname = usePathname();
  const navy = theme === "navy";
  const items = useCartStore((state) => state.items);
  const [cartOpen, setCartOpen] = useState(false);
  // Avoids a hydration flash: the persisted cart rehydrates after mount, same
  // guard CartButton uses.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const markMounted = () => setMounted(true);
    markMounted();
  }, []);

  const cartCount = mounted ? cartItemCount(items) : 0;

  return (
    <>
      <nav
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-between border-t px-1 backdrop-blur-md lg:hidden",
          navy ? "border-navy-line bg-navy-deep/95" : "border-ink/10 bg-ivory/95",
        )}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Shop navigation"
      >
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const isSearch = label === "Search";
          const path = href.split("?")[0].split("#")[0];
          const active = !isSearch && (path === "/" ? pathname === "/" : pathname.startsWith(path));
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium",
                navy
                  ? active
                    ? "text-gold"
                    : "text-navy-muted"
                  : active
                    ? "text-ink"
                    : "text-ink/50",
              )}
            >
              <Icon className="size-5" strokeWidth={active ? 2.25 : 2} />
              {label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className={cn(
            "relative flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium",
            navy ? "text-navy-muted" : "text-ink/50",
          )}
        >
          <span className="relative">
            <ShoppingBag className="size-5" strokeWidth={2} />
            {cartCount > 0 && (
              <span
                className={cn(
                  "absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold",
                  navy ? "bg-gold text-navy-deep" : "bg-ink text-ivory",
                )}
              >
                {cartCount}
              </span>
            )}
          </span>
          Cart
        </button>
      </nav>
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </>
  );
}
