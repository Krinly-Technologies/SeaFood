"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, Search, ShoppingBag, UserRound } from "lucide-react";

import { CartDrawer } from "@/components/storefront/CartDrawer";
import { useCartStore, cartItemCount } from "@/lib/cart/store";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/shop", label: "Categories", icon: LayoutGrid },
  { href: "/shop#search", label: "Search", icon: Search },
  { href: "/account/orders", label: "Orders", icon: UserRound },
] as const;

// Fixed bottom tab bar for the customer-facing app. Desktop keeps the regular
// header nav (lg:hidden here); pages that render this need pb-20 lg:pb-0 so
// content clears it.
export default function MobileBottomNav() {
  const pathname = usePathname();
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
        className="fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-between border-t border-ink/10 bg-ivory/95 px-1 backdrop-blur-md lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Shop navigation"
      >
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href.split("#")[0]);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium",
                active ? "text-ink" : "text-ink/50",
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
          className="relative flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium text-ink/50"
        >
          <span className="relative">
            <ShoppingBag className="size-5" strokeWidth={2} />
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[9px] font-semibold text-ivory">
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
