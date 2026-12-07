import type { Metadata } from "next";
import Link from "next/link";
import { Calendar, Truck } from "lucide-react";

import PushOptIn from "@/components/notifications/PushOptIn";
import RegisterServiceWorker from "@/components/rider/RegisterServiceWorker";
import { getSessionUser } from "@/lib/auth/dal";

export const metadata: Metadata = {
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "AFW Rider", statusBarStyle: "black-translucent" },
};

export const viewport = {
  themeColor: "#103c46",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

const TABS = [
  { href: "/rider", label: "Today", icon: Truck },
  { href: "/rider/availability", label: "Availability", icon: Calendar },
];

// Phone-first, one-handed surface: a bottom tab bar rather than AdminNav's
// sidebar/hamburger, which assumes a desk and a mouse. The tab bar itself is
// only shown once signed in — this layout also covers /rider/login, where a
// bar linking to protected pages would be noise (and getSessionUser(), unlike
// requireRole(), never redirects, so the login page renders normally).
export default async function RiderLayout({ children }: LayoutProps<"/rider">) {
  const user = await getSessionUser();
  const signedIn = user?.role === "delivery";

  return (
    <div className={`min-h-full bg-ivory-dim ${signedIn ? "pb-20" : ""}`}>
      {signedIn && (
        <>
          <RegisterServiceWorker />
          <PushOptIn />
        </>
      )}
      <div className="mx-auto max-w-md px-4 py-6">{children}</div>

      {signedIn && (
        <nav className="fixed inset-x-0 bottom-0 border-t border-line bg-surface">
          <div className="mx-auto flex max-w-md">
            {TABS.map((tab) => (
              <Link
                key={tab.href}
                href={tab.href}
                className="flex flex-1 flex-col items-center gap-0.5 py-2.5 text-text-muted hover:text-ink"
              >
                <tab.icon className="size-5" aria-hidden />
                <span className="text-[11px] font-medium">{tab.label}</span>
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
