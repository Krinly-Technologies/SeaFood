"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";

// A persistent, non-obstructive mobile ordering CTA for the marketing page.
// Appears once the hero's own "Order Online Now" button has scrolled past,
// so mobile visitors always have one tap into /shop without a thin bar
// competing with the hero on first load. Desktop keeps Nav's own CTA.
export default function MobileOrderBar() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > window.innerHeight * 0.7);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-40 px-4 pb-4 transition-all duration-300 lg:hidden ${
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"
      }`}
    >
      <Link
        href="/shop"
        className="flex w-full items-center justify-center gap-2 rounded-full bg-gold px-5 py-3.5 text-sm font-semibold text-ink shadow-[0_12px_30px_rgba(182,138,59,0.45)]"
      >
        <ShoppingBag className="h-4 w-4" strokeWidth={2} />
        Order Online — Shop Today&apos;s Catch
      </Link>
    </div>
  );
}
