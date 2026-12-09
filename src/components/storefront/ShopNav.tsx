import Image from "next/image";
import Link from "next/link";
import { ShoppingBasket, UserRound } from "lucide-react";

import { CartButton } from "@/components/storefront/CartDrawer";
import InstallAppButton from "@/components/pwa/InstallAppButton";
import { getSessionUser } from "@/lib/auth/dal";

export default async function ShopNav({
  theme = "light",
}: {
  /** "navy" is opt-in, used only on /shop — see CLAUDE.md on preserving the marketing site. */
  theme?: "light" | "navy";
} = {}) {
  const user = await getSessionUser();
  const navy = theme === "navy";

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
