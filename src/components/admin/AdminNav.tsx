"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Fish,
  Boxes,
  Truck,
  Settings,
  Menu,
  X,
  ClipboardList,
  Ticket,
  Navigation,
  Wallet,
  LayoutPanelTop,
  BarChart3,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import SignOutButton from "@/components/auth/SignOutButton";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/orders", label: "Orders", icon: ClipboardList },
  { href: "/admin/dispatch", label: "Dispatch", icon: Navigation },
  { href: "/admin/catalogue", label: "Catalogue", icon: Fish },
  { href: "/admin/storefront", label: "Storefront", icon: LayoutPanelTop },
  { href: "/admin/inventory", label: "Inventory", icon: Boxes },
  { href: "/admin/delivery", label: "Delivery", icon: Truck },
  { href: "/admin/settlements", label: "Settlements", icon: Wallet },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/coupons", label: "Coupons", icon: Ticket },
  { href: "/admin/settings", label: "Settings", icon: Settings },
] as const;

export default function AdminNav({
  name,
  email,
}: {
  name: string | null;
  email: string | null;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // "/admin" must not stay highlighted on every sub-route.
  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  const links = (
    <ul className="space-y-0.5">
      {NAV.map(({ href, label, icon: Icon }) => (
        <li key={href}>
          <Link
            href={href}
            onClick={() => setOpen(false)}
            aria-current={isActive(href) ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
              isActive(href)
                ? "bg-ink text-ivory"
                : "text-text-muted hover:bg-surface-muted hover:text-text-strong",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      {/* Mobile bar */}
      <div className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 lg:hidden">
        <Link href="/admin" className="flex items-center gap-2">
          <Image
            src="/assets/brand/logo.jpeg"
            alt=""
            width={28}
            height={28}
            className="h-7 w-7 rounded-full object-cover"
          />
          <span className="font-display text-sm font-medium text-ink">Annai Admin</span>
        </Link>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          {open ? <X aria-hidden /> : <Menu aria-hidden />}
        </Button>
      </div>

      {open && (
        <nav className="border-b border-line bg-surface px-4 py-3 lg:hidden">
          {links}
          <div className="mt-3 border-t border-line pt-3">
            <SignOutButton variant="ghost" />
          </div>
        </nav>
      )}

      {/* Desktop sidebar */}
      <nav className="hidden w-60 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <Link href="/admin" className="flex items-center gap-2.5 px-5 py-5">
          <Image
            src="/assets/brand/logo.jpeg"
            alt=""
            width={32}
            height={32}
            className="h-8 w-8 rounded-full object-cover ring-1 ring-ink/10"
          />
          <span className="font-display text-base font-medium tracking-tight text-ink">
            Annai Admin
          </span>
        </Link>

        <div className="flex-1 px-3">{links}</div>

        <div className="space-y-2 border-t border-line px-5 py-4">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-text-strong">{name ?? "Admin"}</p>
            {email && <p className="truncate text-xs text-text-faint">{email}</p>}
          </div>
          <SignOutButton variant="ghost" />
        </div>
      </nav>
    </>
  );
}
