"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Menu, Phone, ShoppingBag, X } from "lucide-react";
import { NAV_LINKS, SITE } from "@/lib/site";

export default function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-[60] transition-colors duration-500 ${
        scrolled || open
          ? "bg-ivory/90 shadow-[0_1px_0_rgba(16,60,70,0.08)] backdrop-blur-md"
          : "bg-transparent"
      }`}
    >
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3 sm:px-8">
        <Link
          href="#home"
          className="flex items-center gap-2.5"
          onClick={() => setOpen(false)}
        >
          <Image
            src="/assets/brand/logo.jpeg"
            alt="Annai Fish World logo"
            width={38}
            height={38}
            className="h-9 w-9 rounded-full object-cover ring-1 ring-ink/10"
          />
          <span
            className={`font-display text-base font-medium tracking-tight sm:text-lg ${
              scrolled || open ? "text-ink" : "text-ivory drop-shadow-sm"
            }`}
          >
            Annai Fish World
          </span>
        </Link>

        <ul className="hidden items-center gap-8 lg:flex">
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                className={`text-sm font-medium tracking-wide transition-colors hover:text-gold ${
                  scrolled ? "text-ink-soft" : "text-ivory/90 drop-shadow-sm"
                }`}
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <Link
            href="/shop"
            className="hidden items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-gold/85 sm:inline-flex"
          >
            <ShoppingBag className="h-3.5 w-3.5" strokeWidth={2} />
            Order Online
          </Link>
          <a
            href={SITE.phoneHref}
            className="hidden items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-ivory transition-colors hover:bg-ink-soft sm:inline-flex"
          >
            <Phone className="h-3.5 w-3.5" strokeWidth={2} />
            Call Now
          </a>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full lg:hidden ${
              scrolled || open
                ? "text-ink"
                : "text-ivory drop-shadow-sm"
            }`}
          >
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.35, ease: "easeInOut" }}
            className="overflow-hidden bg-ivory lg:hidden"
          >
            <ul className="flex flex-col gap-1 px-5 pb-6 pt-2">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className="block rounded-lg px-3 py-3 text-base font-medium text-ink transition-colors hover:bg-ivory-dim"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li className="mt-2">
                <Link
                  href="/shop"
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-center gap-2 rounded-full bg-gold px-5 py-3 text-base font-medium text-ink"
                >
                  <ShoppingBag className="h-4 w-4" strokeWidth={2} />
                  Order Online
                </Link>
              </li>
              <li>
                <a
                  href={SITE.phoneHref}
                  className="flex items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-base font-medium text-ivory"
                >
                  <Phone className="h-4 w-4" strokeWidth={2} />
                  Call {SITE.phoneDisplay}
                </a>
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
