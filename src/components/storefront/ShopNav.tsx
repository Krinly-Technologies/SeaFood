import Image from "next/image";
import Link from "next/link";
import { ShoppingBasket, UserRound } from "lucide-react";

import { CartButton } from "@/components/storefront/CartDrawer";
import InstallAppButton from "@/components/pwa/InstallAppButton";
import { getSessionUser } from "@/lib/auth/dal";
import { SITE } from "@/lib/site";

export default async function ShopNav({
  theme = "light",
}: {
  /** "navy" and "storefront" are opt-in, used only on /shop — see CLAUDE.md
   * on preserving the marketing site. "storefront" is the premium light
   * catalogue redesign: a compact navy header over a white page. */
  theme?: "light" | "navy" | "storefront";
} = {}) {
  const user = await getSessionUser();
  const navy = theme === "navy";
  const storefront = theme === "storefront";

  if (storefront) {
    return (
      <header className="sticky top-0 z-50 bg-navy">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <Image
              src="/assets/brand/logo.jpeg"
              alt={`${SITE.name} logo`}
              width={38}
              height={38}
              className="h-9 w-9 rounded-full object-cover ring-1 ring-white/15"
            />
            <span className="leading-tight">
              <span className="block font-display text-base font-semibold text-white">
                {SITE.name}
              </span>
              <span className="block text-xs text-navy-muted">
                Fresh Seafood, {SITE.address.city}
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-1">
            <InstallAppButton theme="navy" />
            {user ? (
              <Link
                href="/account"
                className="flex h-10 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-white/90 hover:bg-white/10 sm:px-3"
              >
                <UserRound className="size-5" />
                <span className="hidden sm:inline">{user.fullName?.split(" ")[0] ?? "Account"}</span>
              </Link>
            ) : (
              <Link
                href="/login?next=/shop"
                className="flex h-10 items-center rounded-full px-2.5 text-sm font-medium text-white/90 hover:bg-white/10 sm:px-3"
              >
                Sign in
              </Link>
            )}
            <span className="text-white/90">
              <CartButton />
            </span>
          </div>
        </nav>
      </header>
    );
  }

  return (
    <header
      className={
        navy
          ? "sticky top-0 z-50 border-b border-navy-line bg-navy-deep/90 backdrop-blur-md"
          : "sticky top-0 z-50 border-b border-ink/10 bg-ivory/95 backdrop-blur-md"
      }
    >
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <Image
            src="/assets/brand/logo.jpeg"
            alt="Annai Fish World logo"
            width={34}
            height={34}
            className={`h-8 w-8 rounded-full object-cover ring-1 ${navy ? "ring-white/15" : "ring-ink/10"}`}
          />
          <span
            className={`font-display text-base font-medium tracking-tight ${navy ? "text-navy-ivory" : "text-ink"}`}
          >
            Annai Fish World
          </span>
        </Link>

        <Link
          href="/shop"
          className={
            navy
              ? "hidden items-center gap-1.5 text-sm font-medium text-navy-muted hover:text-navy-ivory sm:flex"
              : "hidden items-center gap-1.5 text-sm font-medium text-ink/70 hover:text-ink sm:flex"
          }
        >
          <ShoppingBasket className="size-4" />
          Today&apos;s Catch
        </Link>

        <div className="flex items-center gap-2">
          <InstallAppButton theme={theme} />
          {user ? (
            <Link
              href="/account/orders"
              className={
                navy
                  ? "flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-navy-ivory/90 hover:bg-white/5"
                  : "flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink/80 hover:bg-ink/5"
              }
            >
              <UserRound className="size-4" />
              <span className="hidden sm:inline">{user.fullName?.split(" ")[0] ?? "Account"}</span>
            </Link>
          ) : (
            <Link
              href="/login?next=/shop"
              className={
                navy
                  ? "flex h-10 items-center rounded-full px-3 text-sm font-medium text-navy-ivory/90 hover:bg-white/5"
                  : "flex h-10 items-center rounded-full px-3 text-sm font-medium text-ink/80 hover:bg-ink/5"
              }
            >
              Sign in
            </Link>
          )}
          <span className={navy ? "text-navy-ivory/90" : "text-ink/80"}>
            <CartButton />
          </span>
        </div>
      </nav>
    </header>
  );
}
