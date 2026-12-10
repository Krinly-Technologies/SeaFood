"use client";

import { useEffect, type ReactNode } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

// Height of Nav's fixed header plus a little air, so a section's heading lands
// below the bar instead of under it.
const NAV_OFFSET = 72;

// Document-relative scroll position for a "#section" hash, or null if this page
// has no such element.
function sectionScrollTop(hash: string): number | null {
  if (!hash || hash === "#") return null;

  let element: HTMLElement | null;
  try {
    element = document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
  if (!element) return null;

  // HeroCatchScene pins its section with ScrollTrigger. GSAP wraps a pinned
  // element in a .pin-spacer and makes it position:fixed while pinned, so the
  // element's own rect reports "top of the viewport" wherever the page is
  // scrolled: a "Home" click mid-hero went nowhere. The spacer is what sits
  // in the document flow.
  const parent = element.parentElement;
  const anchor = parent?.classList.contains("pin-spacer") ? parent : element;
  const top = anchor.getBoundingClientRect().top + window.scrollY;

  return Math.max(0, top - NAV_OFFSET);
}

export default function SmoothScroll({ children }: { children: ReactNode }) {
  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let lenis: Lenis | null = null;
    let raf: ((time: number) => void) | null = null;

    if (!prefersReduced) {
      lenis = new Lenis({
        duration: 1.1,
        smoothWheel: true,
      });

      lenis.on("scroll", ScrollTrigger.update);

      const lenisInstance = lenis;
      raf = (time: number) => {
        lenisInstance.raf(time * 1000);
      };
      gsap.ticker.add(raf);
      gsap.ticker.lagSmoothing(0);
    }

    const scrollToY = (top: number, immediate = false) => {
      if (lenis) {
        lenis.scrollTo(top, { immediate, force: true });
      } else {
        window.scrollTo({ top, behavior: immediate || prefersReduced ? "auto" : "smooth" });
      }
    };

    // Same-page section links (Nav, Footer, mobile menu). Left to the browser,
    // these did an instant native jump that ignored the fixed header and the
    // pinned hero, and that fought Lenis's own scroll position. Capture phase,
    // so this runs before next/link's handler, which skips navigation once
    // the event is defaultPrevented.
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.target && link.target !== "_self") return;

      const url = new URL(link.href, window.location.href);
      if (
        url.origin !== window.location.origin ||
        url.pathname !== window.location.pathname ||
        !url.hash
      ) {
        return;
      }

      const top = sectionScrollTop(url.hash);
      if (top === null) return;

      event.preventDefault();
      scrollToY(top);
      if (window.location.hash !== url.hash) {
        window.history.pushState(window.history.state, "", url.hash);
      }
    };
    document.addEventListener("click", onClick, true);

    // Arriving from another page with a hash (e.g. the footer's "/#journey"
    // link on /shop). The browser and the router scroll to the section before
    // the hero's pin spacer and late-loading images settle the layout, so the
    // visitor ended up partway through the hero animation instead. Re-align
    // once now and once after the page finishes loading, unless the visitor
    // has started scrolling on their own.
    let userScrolled = false;
    const markUserScrolled = () => {
      userScrolled = true;
    };
    const userScrollEvents = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    for (const name of userScrollEvents) {
      window.addEventListener(name, markUserScrolled, { passive: true, once: true });
    }

    const alignToHash = () => {
      if (userScrolled) return;
      const top = sectionScrollTop(window.location.hash);
      if (top !== null) scrollToY(top, true);
    };

    const alignFrame = requestAnimationFrame(alignToHash);

    const onLoad = () => {
      ScrollTrigger.refresh();
      alignToHash();
    };
    if (document.readyState !== "complete") {
      window.addEventListener("load", onLoad, { once: true });
    }

    return () => {
      cancelAnimationFrame(alignFrame);
      window.removeEventListener("load", onLoad);
      for (const name of userScrollEvents) {
        window.removeEventListener(name, markUserScrolled);
      }
      document.removeEventListener("click", onClick, true);
      if (raf) gsap.ticker.remove(raf);
      lenis?.destroy();
    };
  }, []);

  return <>{children}</>;
}
