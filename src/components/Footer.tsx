import Image from "next/image";
import { MapPin, Phone } from "lucide-react";
import { NAV_LINKS, SITE } from "@/lib/site";

export default function Footer() {
  return (
    <footer className="relative bg-ink px-5 pb-8 pt-16 sm:px-8 sm:pt-20">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-10 border-b border-ivory/10 pb-12 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <Image
              src="/assets/brand/logo.jpeg"
              alt={`${SITE.name} logo`}
              width={48}
              height={48}
              className="h-12 w-12 rounded-full object-cover ring-1 ring-ivory/15"
            />
            <div>
              <p className="font-display text-xl font-medium text-ivory">
                {SITE.name}
              </p>
              <p className="mt-1 text-sm text-ivory/60">
                Founded by {SITE.founder}
              </p>
            </div>
          </div>

          <nav aria-label="Footer navigation">
            <ul className="grid grid-cols-2 gap-x-10 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-8">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="text-sm text-ivory/70 transition-colors hover:text-gold"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex flex-col gap-2.5 text-sm text-ivory/70">
            <a
              href={SITE.phoneHref}
              className="flex items-center gap-2 transition-colors hover:text-gold"
            >
              <Phone className="h-4 w-4" strokeWidth={1.75} />
              {SITE.phoneDisplay}
            </a>
            <span className="flex items-center gap-2">
              <MapPin className="h-4 w-4" strokeWidth={1.75} />
              {SITE.location}
            </span>
            <a href="/delivery-areas" className="transition-colors hover:text-gold">
              Delivery areas
            </a>
          </div>
        </div>

        <p className="pt-6 text-center text-xs text-ivory/40 sm:text-left">
          &copy; {new Date().getFullYear()} {SITE.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
