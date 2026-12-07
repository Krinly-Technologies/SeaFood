"use client";

import { useLayoutEffect, useRef } from "react";
import Image from "next/image";
import { motion } from "motion/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Link from "next/link";
import { Phone, ShoppingBag } from "lucide-react";
import MagneticButton from "@/components/MagneticButton";
import { SITE } from "@/lib/site";

gsap.registerPlugin(ScrollTrigger);

export default function FinalCTA() {
  const sectionRef = useRef<HTMLElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    const bg = bgRef.current;
    if (!section || !bg) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        bg,
        { scale: 1.2, y: -40 },
        {
          scale: 1,
          y: 40,
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top bottom",
            end: "bottom top",
            scrub: 0.8,
          },
        }
      );
    }, section);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="contact"
      ref={sectionRef}
      className="relative flex min-h-[85vh] items-center justify-center overflow-hidden px-5 py-28 text-center sm:px-8"
    >
      <div ref={bgRef} className="absolute inset-0">
        <Image
          src="/assets/fish-animation/backgrounds/hero.png"
          alt=""
          fill
          sizes="100vw"
          className="object-cover"
          aria-hidden="true"
        />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/80 via-ink/55 to-ink/90" />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className="relative flex max-w-2xl flex-col items-center"
      >
        <span className="text-xs font-medium uppercase tracking-[0.35em] text-gold">
          06 &mdash; Visit the Stall
        </span>
        <h2 className="mt-5 font-display text-4xl font-medium leading-[1.05] text-ivory sm:text-5xl md:text-6xl">
          Annai Fish Stall
        </h2>
        <p className="mt-5 max-w-md text-base text-ivory/80 sm:text-lg">
          Fresh off the Chennai coast. Call ahead, and {SITE.founder} will
          have your catch ready.
        </p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/shop"
            className="inline-flex items-center gap-3 rounded-full bg-gold px-8 py-4 text-base font-medium text-ink shadow-[0_18px_40px_rgba(182,138,59,0.35)] transition-colors hover:bg-ivory"
          >
            <ShoppingBag className="h-5 w-5" strokeWidth={2} />
            Order Online
          </Link>
          <MagneticButton
            href={SITE.phoneHref}
            ariaLabel={`Call Annai Fish Stall at ${SITE.phoneDisplay}`}
            className="inline-flex items-center gap-3 rounded-full border border-ivory/40 px-8 py-4 text-base font-medium text-ivory transition-colors hover:bg-ivory/10"
          >
            <Phone className="h-5 w-5" strokeWidth={2} />
            Call Now &mdash; {SITE.phoneDisplay}
          </MagneticButton>
        </div>

        <span className="mt-5 text-xs uppercase tracking-[0.3em] text-ivory/60">
          {SITE.location}
        </span>
      </motion.div>
    </section>
  );
}
