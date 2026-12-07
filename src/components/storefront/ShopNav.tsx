import Image from "next/image";
import Link from "next/link";
import { ShoppingBasket, UserRound } from "lucide-react";

import { CartButton } from "@/components/storefront/CartDrawer";
import { getSessionUser } from "@/lib/auth/dal";

export default async function ShopNav() {
  const user = await getSessionUser();

  return (
    <header className="sticky top-0 z-50 border-b border-ink/10 bg-ivory/95 backdrop-blur-md">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <Image
            src="/assets/brand/logo.jpeg"
            alt="Annai Fish World logo"
            width={34}
            height={34}
            className="h-8 w-8 rounded-full object-cover ring-1 ring-ink/10"
          />
          <span className="font-display text-base font-medium tracking-tight text-ink">
            Annai Fish World
          </span>
        </Link>

        <Link
          href="/shop"
          className="hidden items-center gap-1.5 text-sm font-medium text-ink/70 hover:text-ink sm:flex"
        >
          <ShoppingBasket className="size-4" />
          Today&apos;s Catch
        </Link>

        <div className="flex items-center gap-1">
          {user ? (
            <Link
              href="/account/orders"
              className="flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink/80 hover:bg-ink/5"
            >
              <UserRound className="size-4" />
              <span className="hidden sm:inline">{user.fullName?.split(" ")[0] ?? "Account"}</span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="flex h-10 items-center rounded-full px-3 text-sm font-medium text-ink/80 hover:bg-ink/5"
            >
              Sign in
            </Link>
          )}
          <CartButton />
        </div>
      </nav>
    </header>
  );
}
