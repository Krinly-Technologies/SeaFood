"use client";

import { useLayoutEffect, useRef } from "react";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const STEPS = [
  {
    index: "01",
    title: "Selected at the harbor",
    body: "The day begins at Chennai's fishing harbor, where the freshest catch comes in off the boats each morning.",
    image: "/assets/stock/chennai-fish-market.jpg",
    alt: "Fishermen unloading the day's catch at a Chennai fishing harbor",
    credit: null,
  },
  {
    index: "02",
    title: "Cleaned at the stall",
    body: "Mahendran cleans and prepares each fish, prawn, and crab by hand at Annai Fish Stall, ready exactly as you need it.",
    image: "/assets/categories/fish.jpg",
    alt: "A whole seer fish, cleaned and ready",
    credit: null,
  },
  {
    index: "03",
    title: "Carried to your table",
    body: "From the coast to the stall to your kitchen  seafood that keeps its freshness the whole way.",
    image: "/assets/stock/fish-served.png",
    alt: "Freshly prepared seafood served and ready at the table",
    credit: null,
  },
] as const;

export default function StallToTable() {
  const sectionRef = useRef<HTMLElement>(null);
  const panelRefs = useRef<Array<HTMLDivElement | null>>([]);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const ctx = gsap.context(() => {
      panelRefs.current.forEach((panel) => {
        if (!panel) return;
        const media = panel.querySelector<HTMLElement>("[data-media]");
        const copy = panel.querySelector<HTMLElement>("[data-copy]");

        if (prefersReduced) {
          if (media) gsap.set(media, { clipPath: "inset(0% 0% 0% 0%)" });
          return;
        }

        if (media) {
          gsap.fromTo(
            media,
            { clipPath: "inset(0% 0% 100% 0%)", scale: 1.15 },
            {
              clipPath: "inset(0% 0% 0% 0%)",
              scale: 1,
              ease: "none",
              scrollTrigger: {
                trigger: panel,
                start: "top 85%",
                end: "top 30%",
                scrub: 0.7,
              },
            }
          );
        }
        if (copy) {
          gsap.fromTo(
            copy,
            { opacity: 0, y: 28 },
            {
              opacity: 1,
              y: 0,
              ease: "none",
              scrollTrigger: {
                trigger: panel,
                start: "top 85%",
                end: "top 45%",
                scrub: 0.7,
              },
            }
          );
        }
      });
    }, section);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="journey"
      ref={sectionRef}
      className="relative bg-ivory px-5 py-24 sm:px-8 sm:py-32"
    >
      <div className="mx-auto max-w-6xl">
        <div className="mb-16 flex flex-col gap-3 sm:mb-20">
          <span className="text-xs font-medium uppercase tracking-[0.35em] text-gold">
            04 &mdash; The Journey
          </span>
          <h2 className="max-w-xl font-display text-4xl font-medium leading-[1.05] text-ink sm:text-5xl md:text-6xl">
            From our stall to your table
          </h2>
        </div>

        <div className="flex flex-col gap-20 sm:gap-28">
          {STEPS.map((step, i) => (
            <div
              key={step.index}
              ref={(el) => {
                panelRefs.current[i] = el;
              }}
              className={`grid items-center gap-8 lg:grid-cols-2 lg:gap-16 ${
                i % 2 === 1 ? "lg:[&>*:first-child]:order-2" : ""
              }`}
            >
              <div
                data-media
                className="relative aspect-[4/3] w-full overflow-hidden rounded-[1.75rem]"
              >
                {step.image ? (
                  <Image
                    src={step.image}
                    alt={step.alt}
                    fill
                    sizes="(max-width: 1024px) 90vw, 560px"
                    className="object-cover"
                  />
                ) : (
                  <div className="relative h-full w-full bg-ink">
                    <Image
                      src="/assets/fish-animation/backgrounds/body.png"
                      alt="Illustrated coastal seafood pattern"
                      fill
                      sizes="(max-width: 1024px) 90vw, 560px"
                      className="object-cover opacity-80"
                    />
                  </div>
                )}
                {step.credit && (
                  <span className="absolute bottom-2 right-3 text-[10px] text-ivory/70">
                    {step.credit}
                  </span>
                )}
              </div>

              <div data-copy>
                <span className="font-display text-6xl font-medium text-gold/40 sm:text-7xl">
                  {step.index}
                </span>
                <h3 className="mt-2 font-display text-2xl font-medium text-ink sm:text-3xl">
                  {step.title}
                </h3>
                <p className="mt-4 max-w-md text-base leading-relaxed text-ink-soft">
                  {step.body}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
