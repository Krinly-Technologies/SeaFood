"use client";

import { useLayoutEffect, useRef } from "react";
import Image from "next/image";
import { motion } from "motion/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const GALLERY = [
  {
    src: "/assets/categories/fish.jpg",
    alt: "Whole fresh seer fish",
    caption: "The whole catch, cleaned to order",
    span: "lg:row-span-2",
  },
  {
    src: "/assets/fish-animation/collection/fish-group-final.png",
    alt: "A selection of the day's fresh catch on ice",
    caption: "A stall-side selection, laid out fresh",
    span: "",
  },
  {
    src: "/assets/categories/crab.jpg",
    alt: "Fresh mud crab",
    caption: "Mud crab, cleaned on request",
    span: "",
  },
  {
    src: "/assets/categories/prawns.jpg",
    alt: "Fresh prawns",
    caption: "Firm, hand-picked prawns",
    span: "",
  },
  {
    src: "/assets/categories/other.jpg",
    alt: "Fresh squid",
    caption: "Squid and the rest of the coastal catch",
    span: "",
  },
] as const;

export default function FreshCatchShowcase() {
  const sectionRef = useRef<HTMLElement>(null);
  const imgRefs = useRef<Array<HTMLDivElement | null>>([]);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      imgRefs.current.forEach((el, i) => {
        if (!el) return;
        gsap.fromTo(
          el,
          { y: i % 2 === 0 ? -24 : 24 },
          {
            y: i % 2 === 0 ? 24 : -24,
            ease: "none",
            scrollTrigger: {
              trigger: section,
              start: "top bottom",
              end: "bottom top",
              scrub: 0.6,
            },
          }
        );
      });
    }, section);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="gallery"
      ref={sectionRef}
      className="relative bg-ivory-dim px-5 py-24 sm:px-8 sm:py-32"
    >
      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.6 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="mb-12 flex flex-col gap-3 sm:mb-16"
        >
          <span className="text-xs font-medium uppercase tracking-[0.35em] text-gold">
            03 &mdash; Fresh Catch
          </span>
          <h2 className="max-w-xl font-display text-4xl font-medium leading-[1.05] text-ink sm:text-5xl md:text-6xl">
            A gallery of the daily catch
          </h2>
        </motion.div>

        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 lg:grid-rows-2">
          {GALLERY.map((photo, i) => (
            <motion.div
              key={photo.src}
              initial={{ opacity: 0, y: 32 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.7, delay: (i % 3) * 0.08, ease: "easeOut" }}
              className={`group relative aspect-square overflow-hidden rounded-2xl bg-ink-soft/5 ring-1 ring-ink/5 ${photo.span} ${i === 0 ? "lg:aspect-auto" : ""}`}
            >
              <div
                ref={(el) => {
                  imgRefs.current[i] = el;
                }}
                className="absolute inset-[-10%]"
              >
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  sizes="(max-width: 1024px) 50vw, 33vw"
                  className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                />
              </div>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
              <p className="pointer-events-none absolute bottom-4 left-4 right-4 translate-y-2 text-sm font-medium text-ivory opacity-0 transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100">
                {photo.caption}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
