"use client";

import { useLayoutEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { ChevronDown, Fish as FishIcon, ShoppingBag } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const REVEAL_WORDS = ["Explore", "Our", "Fresh", "Catch"];

export default function HeroCatchScene() {
  const sectionRef = useRef<HTMLElement>(null);
  const brandRef = useRef<HTMLDivElement>(null);
  const fishRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const groupBaseImgRef = useRef<HTMLImageElement>(null);
  const groupFinalImgRef = useRef<HTMLImageElement>(null);
  const revealRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    const brand = brandRef.current;
    const fish = fishRef.current;
    const frame = frameRef.current;
    const groupBase = groupBaseImgRef.current;
    const groupFinal = groupFinalImgRef.current;
    const reveal = revealRef.current;

    if (!section || !brand || !fish || !frame || !groupBase || !groupFinal || !reveal) {
      return;
    }

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const ctx = gsap.context(() => {
      if (prefersReduced) {
        gsap.set([groupBase, groupFinal], { opacity: 0 });
        gsap.set(reveal, { opacity: 0, y: 24 });

        gsap
          .timeline({
            scrollTrigger: {
              trigger: section,
              start: "top 65%",
              once: true,
            },
            defaults: { ease: "power2.out", duration: 0.6 },
          })
          .to(brand, { opacity: 0 }, 0)
          .to(fish, { opacity: 0 }, 0)
          .to(groupFinal, { opacity: 1 }, 0)
          .to(reveal, { opacity: 1, y: 0 }, 0.1);

        return;
      }

      gsap.matchMedia().add(
        {
          isMobile: "(max-width: 767px)",
        },
        (context) => {
          const { isMobile } = context.conditions as { isMobile: boolean };

          const sectionRect = section.getBoundingClientRect();
          const fishRect = fish.getBoundingClientRect();
          const frameRect = frame.getBoundingClientRect();

          const restCenterX = sectionRect.width / 2;
          const restCenterY = sectionRect.height / 2;

          const frameTop = frameRect.top - sectionRect.top;
          const frameLeft = frameRect.left - sectionRect.left;

          const landingCenterX = frameLeft + frameRect.width * 0.5;
          const landingCenterY = frameTop + frameRect.height * 0.34;

          const landingWidth = frameRect.width * 0.94;
          const landingScale = landingWidth / fishRect.width;

          const deltaX = landingCenterX - restCenterX;
          const deltaY = landingCenterY - restCenterY;

          gsap.set(fish, { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 });
          gsap.set([groupBase, groupFinal], { opacity: 0 });
          gsap.set(groupBase, { y: 24, scale: 1.04 });
          gsap.set(reveal, { opacity: 0, y: 28 });

          const scrollLength = isMobile ? "+=300%" : "+=420%";

          const tl = gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
              trigger: section,
              start: "top top",
              end: scrollLength,
              scrub: 1,
              pin: true,
              anticipatePin: 1,
              invalidateOnRefresh: true,
            },
          });

          tl.to(brand, { opacity: 0, y: -16, duration: 0.1 }, 0)
            .to(
              fish,
              { rotate: 360, duration: 0.4, ease: "power1.inOut" },
              0.06
            )
            .to(
              fish,
              {
                x: deltaX,
                y: deltaY,
                scale: landingScale,
                duration: 0.56,
                ease: "power2.inOut",
              },
              0.28
            )
            .to(
              groupBase,
              { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: "power2.out" },
              0.36
            )
            .to(fish, { opacity: 0, duration: 0.1 }, 0.82)
            .to(groupFinal, { opacity: 1, duration: 0.16 }, 0.8)
            .to(
              reveal,
              { opacity: 1, y: 0, duration: 0.18, ease: "power2.out" },
              0.85
            );
        }
      );
    }, section);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="home"
      ref={sectionRef}
      className="relative z-0 h-dvh w-full overflow-hidden bg-ivory"
    >
      {/* Ocean backdrop */}
      <Image
        src="/assets/fish-animation/backgrounds/hero.png"
        alt=""
        fill
        sizes="100vw"
        className="object-cover object-center"
        priority
        aria-hidden="true"
      />

      {/* Scrim: darkens the water for text contrast, then settles to an ivory
          landing surface where the fish comes to rest in the collection */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/35 via-ink/10 to-ivory" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[48vh] bg-gradient-to-b from-transparent to-ivory" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,rgba(16,60,70,0.18),transparent_60%)]" />

      {/* Fresh-catch collection, revealed beneath the hero fish */}
      <div
        className="absolute inset-x-0 bottom-[3vh] flex justify-center px-4 sm:bottom-[6vh]"
        aria-hidden="true"
      >
        <div
          ref={frameRef}
          className="relative aspect-[1774/887] w-full max-w-[1100px]"
        >
          <Image
            ref={groupBaseImgRef}
            src="/assets/fish-animation/collection/fish-group-base.png"
            alt=""
            fill
            sizes="(max-width: 768px) 92vw, 1100px"
            className="object-contain opacity-0"
            priority
          />
          <Image
            ref={groupFinalImgRef}
            src="/assets/fish-animation/collection/fish-group-final.png"
            alt=""
            fill
            sizes="(max-width: 768px) 92vw, 1100px"
            className="object-contain opacity-0"
          />
        </div>
      </div>

      {/* Brand mark */}
      <div
        ref={brandRef}
        className="absolute inset-x-0 top-0 z-20 flex flex-col items-center px-6 pt-[12vh] text-center sm:pt-[14vh]"
      >
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="flex items-center gap-2 text-ivory/90 drop-shadow-[0_1px_6px_rgba(16,60,70,0.4)]"
        >
          <FishIcon className="h-4 w-4" strokeWidth={1.5} />
          <span className="text-[11px] font-medium uppercase tracking-[0.35em]">
            Est. Chennai
          </span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.1, ease: "easeOut" }}
          className="mt-4 font-display text-[12vw] font-medium leading-none tracking-tight text-ivory drop-shadow-[0_2px_18px_rgba(16,60,70,0.45)] sm:text-[7.5vw] md:text-6xl lg:text-7xl"
        >
          Annai Fish World
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.22, ease: "easeOut" }}
          className="mt-4 max-w-[22ch] text-sm text-ivory/90 drop-shadow-[0_1px_8px_rgba(16,60,70,0.4)] sm:text-base"
        >
          Fresh seafood, hand-selected daily from the Chennai coast.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.34, ease: "easeOut" }}
          className="pointer-events-auto mt-7"
        >
          <Link
            href="/shop"
            className="inline-flex items-center gap-2.5 rounded-full bg-gold px-7 py-3.5 text-sm font-semibold tracking-wide text-ink shadow-[0_18px_40px_rgba(182,138,59,0.4)] transition-transform hover:scale-105 hover:bg-gold/90 sm:px-8 sm:py-4 sm:text-base"
          >
            <ShoppingBag className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2} />
            Order Online Now
          </Link>
        </motion.div>

        <motion.div
          className="mt-6 flex flex-col items-center gap-1 text-ivory/80 drop-shadow-[0_1px_6px_rgba(16,60,70,0.4)] sm:mt-8"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.5 }}
        >
          {/* <span className="text-[10px] uppercase tracking-[0.3em]">
            Scroll
          </span> */}
          <motion.span
            animate={{ y: [0, 6, 0] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          >
            <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
          </motion.span>
        </motion.div>
      </div>

      {/* Hero seer fish  rotates, travels, and lands into the collection */}
      <div
        className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
        aria-hidden="true"
      >
        <div
          ref={fishRef}
          className="relative will-change-transform"
          style={{ width: "clamp(170px, min(72vw, 48vh), 620px)" }}
        >
          {/* Soft glow behind the fish. A radial gradient rather than a
              blur-3xl filter: this element is rotated and scaled on every
              scroll frame of the pinned hero, and re-rasterising a large blur
              each frame was the main source of scroll jank there. */}
          <div
            className="absolute inset-0 scale-125 bg-[radial-gradient(closest-side,rgba(248,245,238,0.28),rgba(248,245,238,0.12)_55%,transparent)] mix-blend-soft-light"
            aria-hidden="true"
          />
          <div className="relative aspect-[2172/724] w-full">
            <Image
              src="/assets/fish-animation/hero-fish.png"
              alt=""
              fill
              sizes="(max-width: 768px) 72vw, 620px"
              className="object-contain drop-shadow-[0_18px_30px_rgba(16,60,70,0.35)]"
              priority
            />
          </div>
        </div>
      </div>

      {/* Reveal headline */}
      <div
        ref={revealRef}
        className="absolute inset-x-0 bottom-[8vh] z-40 flex justify-center px-6 sm:bottom-[10vh]"
      >
        <h2 className="flex flex-wrap items-center justify-center gap-x-3 font-display text-3xl font-medium text-ink sm:text-4xl md:text-5xl">
          {REVEAL_WORDS.map((word) => (
            <span key={word}>{word}</span>
          ))}
        </h2>
      </div>
    </section>
  );
}
