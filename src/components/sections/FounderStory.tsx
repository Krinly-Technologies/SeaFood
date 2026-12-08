"use client";

import { useLayoutEffect, useRef } from "react";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Phone, Quote } from "lucide-react";
import { SITE } from "@/lib/site";

gsap.registerPlugin(ScrollTrigger);

export default function FounderStory() {
  const sectionRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const imgWrapRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    const frame = frameRef.current;
    const imgWrap = imgWrapRef.current;
    const copy = copyRef.current;
    if (!section || !frame || !imgWrap || !copy) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const ctx = gsap.context(() => {
      if (prefersReduced) {
        gsap.set(frame, { clipPath: "inset(0% 0% 0% 0%)" });
        gsap.set(imgWrap, { scale: 1 });
        return;
      }

      gsap.set(frame, { clipPath: "inset(0% 0% 100% 0%)" });
      gsap.set(imgWrap, { scale: 1.25 });
      gsap.set(copy, { opacity: 0, y: 40 });

      gsap
        .timeline({
          scrollTrigger: {
            trigger: section,
            start: "top 75%",
            end: "top 15%",
            scrub: 0.8,
          },
        })
        .to(frame, { clipPath: "inset(0% 0% 0% 0%)", ease: "none" }, 0)
        .to(imgWrap, { scale: 1, ease: "none" }, 0)
        .to(copy, { opacity: 1, y: 0, ease: "none" }, 0.1);
    }, section);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="founder"
      ref={sectionRef}
      className="relative overflow-hidden bg-ink px-5 py-24 sm:px-8 sm:py-32"
    >
      <Image
        src="/assets/fish-animation/backgrounds/body.png"
        alt=""
        fill
        sizes="100vw"
        className="object-cover opacity-20 mix-blend-soft-light"
        aria-hidden="true"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink via-ink/95 to-ink" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div
          ref={frameRef}
          className="relative mx-auto aspect-[4/5] w-full max-w-sm overflow-hidden rounded-[2rem] bg-gradient-to-b from-ink-soft/40 to-ink lg:max-w-none"
        >
          <div ref={imgWrapRef} className="absolute inset-0">
            <Image
              src="/assets/founder/founder.png"
              alt={`${SITE.founder}, founder of ${SITE.name}, holding freshly caught seer fish`}
              fill
              sizes="(max-width: 1024px) 90vw, 560px"
              className="object-cover object-top"
            />
          </div>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 flex items-center gap-2 text-ivory/90">
            <span className="h-px flex-1 bg-ivory/30" />
            <span className="text-[11px] uppercase tracking-[0.3em]">
              Chennai, Tamil Nadu
            </span>
          </div>
        </div>

        <div ref={copyRef} className="relative">
          <Quote
            className="h-10 w-10 text-gold/70"
            strokeWidth={1.25}
            aria-hidden="true"
          />
          <span className="mt-6 block text-xs font-medium uppercase tracking-[0.35em] text-gold">
            02 &mdash; Meet the Founder
          </span>
          <h2 className="mt-4 font-display text-4xl font-medium leading-[1.05] text-ivory sm:text-5xl md:text-6xl">
            {SITE.founder}
          </h2>
          <p className="mt-6 max-w-lg text-base leading-relaxed text-ivory/80 sm:text-lg">
            {SITE.founder} founded {SITE.historicalName} in Chennai with a
            simple idea: seafood should reach you the way it comes off the
            coast  fresh, honestly handled, and sold by someone who knows
            the catch. That stall is {SITE.name} today.
          </p>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-ivory/80 sm:text-lg">
            Every fish, prawn, and crab at the stall passes through his hands
            before it reaches yours.
          </p>

          <a
            href={SITE.phoneHref}
            className="mt-8 inline-flex items-center gap-2 rounded-full border border-ivory/25 px-6 py-3 text-sm font-medium text-ivory transition-colors hover:bg-ivory hover:text-ink"
          >
            <Phone className="h-4 w-4" strokeWidth={2} />
            Speak with {SITE.founder} &mdash; {SITE.phoneDisplay}
          </a>
        </div>
      </div>
    </section>
  );
}
