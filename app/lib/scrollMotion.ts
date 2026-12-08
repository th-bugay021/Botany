"use client";

import { useEffect, useState, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

/**
 * Shared reduced-motion media listener for marketing sections.
 */
export function usePrefersReducedMotion(): boolean {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reducedMotion;
}

/**
 * Disables continuous scroll parallax when reduced motion is enabled or when device hints
 * indicate constrained CPU/memory/data-saver budgets.
 */
export function useParallaxEnabled(reducedMotion: boolean): boolean {
  const [lowPower, setLowPower] = useState(false);

  useEffect(() => {
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    const isLow =
      (typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 2) ||
      (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) ||
      Boolean(nav.connection?.saveData);
    setLowPower(isLow);
  }, []);

  return !reducedMotion && !lowPower;
}

/**
 * Attaches scroll-scrubbed vertical parallax (`y` transform only) to decorative backdrop layers
 * using `will-change: transform` so back layers move at 0.2x and front fronds at 0.5x speeds.
 */
export function attachBackdropParallax(
  trigger: HTMLElement,
  layers: readonly { el: HTMLElement | null; travelPx: number }[]
): void {
  for (const layer of layers) {
    if (!layer.el) continue;
    gsap.set(layer.el, { willChange: "transform" });
    gsap.fromTo(
      layer.el,
      { y: -layer.travelPx },
      {
        y: layer.travelPx,
        ease: "none",
        scrollTrigger: {
          trigger,
          start: "top bottom",
          end: "bottom top",
          scrub: 0.45,
        },
      }
    );
  }
}

/**
 * Splits a heading element's plain text into wrapped visual lines without external dependencies.
 * Adds generous vertical mask padding with matching negative margin so descenders are never clipped.
 * Returns the inner line spans and a cleanup function restoring the exact original text.
 */
export function splitHeadingIntoLines(headingEl: HTMLElement): {
  lines: HTMLElement[];
  restore: () => void;
} {
  const originalText = headingEl.dataset.rawHeading ?? (headingEl.textContent || "");
  headingEl.dataset.rawHeading = originalText;

  const words = originalText.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return { lines: [], restore: () => {} };
  }

  // Render temporary inline word spans to detect real rendered line breaks accurately
  headingEl.textContent = "";
  const wordSpans: HTMLSpanElement[] = words.map((word, idx) => {
    const span = document.createElement("span");
    span.textContent = word;
    span.style.display = "inline-block";
    headingEl.appendChild(span);
    if (idx < words.length - 1) {
      headingEl.appendChild(document.createTextNode(" "));
    }
    return span;
  });

  const groups: string[][] = [];
  let currentTop: number | null = null;
  for (let i = 0; i < wordSpans.length; i++) {
    const word = words[i];
    const span = wordSpans[i];
    if (!word || !span) continue;
    const rectTop = Math.round(span.getBoundingClientRect().top / 6);
    const lastGroup = groups[groups.length - 1];
    if (currentTop === null || Math.abs(rectTop - currentTop) > 1 || !lastGroup) {
      groups.push([word]);
      currentTop = rectTop;
    } else {
      lastGroup.push(word);
    }
  }

  headingEl.textContent = "";
  const innerLines: HTMLElement[] = [];

  groups.forEach((lineWords, idx) => {
    const mask = document.createElement("span");
    mask.style.display = "inline-block";
    mask.style.overflow = "hidden";
    mask.style.verticalAlign = "bottom";
    mask.style.paddingBlock = "0.18em";
    mask.style.marginBlock = "-0.18em";
    mask.style.paddingInline = "0.08em";
    mask.style.marginInline = "-0.08em";

    const inner = document.createElement("span");
    inner.setAttribute("data-heading-line", "");
    inner.style.display = "inline-block";
    inner.textContent = lineWords.join(" ");

    mask.appendChild(inner);
    headingEl.appendChild(mask);
    if (idx < groups.length - 1) {
      headingEl.appendChild(document.createTextNode(" "));
    }
    innerLines.push(inner);
  });

  return {
    lines: innerLines,
    restore: () => {
      if (headingEl.dataset.rawHeading !== undefined) {
        headingEl.textContent = headingEl.dataset.rawHeading;
      }
    },
  };
}

export interface SectionEntranceResult {
  /** Delay (in seconds) until the heading lines finish so item reveals hand off cleanly inside 2.4s */
  itemDelaySec: number;
}

/**
 * Shared slow section-entrance sequence (Sections 2 to 7):
 * - Divider: 1px line draws left-to-right (scaleX 0 -> 1, 1.4s)
 * - Heading: line-masked slide from translateY(110%) -> 0 (1.25s, stagger 0.12s, power4.out)
 * - Intro: opacity 0 -> 1, translateY(24px) -> 0 (1.0s, starts at +0.35s)
 * Triggers once at "top 75%". Sets all hidden initial states strictly via JS.
 * Under reduced motion or without JS, everything remains completely static and visible.
 */
export function createSectionEntrance({
  sectionRef,
  headingRef,
  introRef,
  dividerRef,
  onEnter,
}: {
  sectionRef: RefObject<HTMLElement | null>;
  headingRef: RefObject<HTMLHeadingElement | null>;
  introRef: RefObject<HTMLElement | null>;
  dividerRef: RefObject<HTMLDivElement | null>;
  onEnter?: (handoffDelaySec: number) => void;
}): () => void {
  const section = sectionRef.current;
  const heading = headingRef.current;
  const intro = introRef.current;
  const divider = dividerRef.current;
  if (!section || !heading) return () => {};
  if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return () => {};
  }

  let restoreHeading: () => void = () => {};

  const entranceCtx = gsap.context(() => {
    const { lines, restore } = splitHeadingIntoLines(heading);
    restoreHeading = restore;

    const headingDuration = 1.25;
    const lineStagger = 0.12;
    const headingFinishSec =
      lines.length > 0 ? headingDuration + (lines.length - 1) * lineStagger : headingDuration;
    // Cap hand-off delay cleanly so total entrance stays comfortably under 2.4s from trigger
    const handoffDelaySec = Math.min(1.45, Math.round(headingFinishSec * 100) / 100);

    section.setAttribute("data-entrance-delay", String(handoffDelaySec));

    if (divider) {
      gsap.set(divider, { scaleX: 0, transformOrigin: "left center", willChange: "transform" });
    }
    if (lines.length > 0) {
      gsap.set(lines, { yPercent: 110, willChange: "transform" });
    }
    if (intro) {
      gsap.set(intro, { opacity: 0, y: 24, willChange: "transform, opacity" });
    }

    let triggered = false;
    ScrollTrigger.create({
      trigger: section,
      start: "top 75%",
      once: true,
      onEnter: () => {
        if (triggered) return;
        triggered = true;
        section.setAttribute("data-entrance-triggered-at", String(Math.round(performance.now())));

        entranceCtx.add(() => {
          if (divider) {
            gsap.to(divider, {
              scaleX: 1,
              duration: 1.4,
              ease: "power3.out",
              clearProps: "willChange",
              overwrite: "auto",
            });
          }
          if (lines.length > 0) {
            gsap.to(lines, {
              yPercent: 0,
              duration: headingDuration,
              stagger: lineStagger,
              ease: "power4.out",
              clearProps: "willChange",
              overwrite: "auto",
            });
          }
          if (intro) {
            gsap.to(intro, {
              opacity: 1,
              y: 0,
              duration: 1.0,
              delay: 0.35,
              ease: "power3.out",
              clearProps: "willChange",
              overwrite: "auto",
            });
          }
        });
        onEnter?.(handoffDelaySec);
      },
    });
  }, section);

  return () => {
    entranceCtx.revert();
    restoreHeading();
    section.removeAttribute("data-entrance-delay");
    section.removeAttribute("data-entrance-triggered-at");
  };
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

let subscriberCount = 0;
let teardownSharedListeners: (() => void) | null = null;

/**
 * Registers shared lifecycle handlers once:
 * - ScrollTrigger.refresh() after web fonts load, window load, and debounced resize
 * - Global visibilitychange pausing for GSAP
 * - Lenis anchor glide (1.6s easeInOutCubic, sticky nav offset, focus heading on arrival, cancel on user scroll)
 */
export function registerScrollTriggerRefresh(): () => void {
  subscriberCount += 1;

  if (subscriberCount === 1) {
    let resizeTimer: number | undefined;
    let alive = true;
    let anchorLenis: Lenis | null = null;
    let anchorRafId: number | null = null;
    let cancelActiveGlide: (() => void) | null = null;

    const refresh = () => {
      if (alive) ScrollTrigger.refresh();
    };

    const onResize = () => {
      if (resizeTimer !== undefined) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(refresh, 160);
    };

    const onVisibilityChange = () => {
      if (!alive) return;
      if (document.hidden) {
        gsap.globalTimeline.pause();
        gsap.ticker.sleep();
      } else {
        gsap.ticker.wake();
        gsap.globalTimeline.resume();
        refresh();
      }
    };

    const stopAnchorGlide = () => {
      if (anchorRafId !== null) {
        cancelAnimationFrame(anchorRafId);
        anchorRafId = null;
      }
      if (anchorLenis) {
        anchorLenis.stop();
        anchorLenis.destroy();
        anchorLenis = null;
      }
      if (cancelActiveGlide) {
        cancelActiveGlide();
        cancelActiveGlide = null;
      }
    };

    const onAnchorClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      const link = target?.closest?.('a[href^="#"]') as HTMLAnchorElement | null;
      if (!link) return;

      const href = link.getAttribute("href");
      if (!href || href === "#") return;

      const targetId = href.slice(1);
      const sectionEl = document.getElementById(targetId);
      if (!sectionEl) return;

      event.preventDefault();

      const focusEl =
        (targetId === "main-content" || targetId === "top"
          ? sectionEl.querySelector("h1, h2") ?? sectionEl
          : sectionEl.querySelector("h1, h2") ?? sectionEl) as HTMLElement;

      if (!focusEl.hasAttribute("tabindex")) {
        focusEl.setAttribute("tabindex", "-1");
      }

      const navEl = document.querySelector("header nav");
      const navOffset = navEl ? Math.ceil(navEl.getBoundingClientRect().bottom + 16) : 88;
      const scrollTargetY =
        targetId === "top"
          ? 0
          : Math.max(0, Math.round(focusEl.getBoundingClientRect().top + window.scrollY - navOffset));

      const applyArrival = () => {
        try {
          if (window.location.hash !== href) {
            window.history.pushState(null, "", href);
          }
        } catch {}
        focusEl.focus({ preventScroll: true });
        ScrollTrigger.update();
      };

      const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      stopAnchorGlide();

      if (prefersReduced) {
        window.scrollTo(0, scrollTargetY);
        applyArrival();
        return;
      }

      const lenis = new Lenis({ smoothWheel: false, syncTouch: false });
      anchorLenis = lenis;

      const onUserScroll = () => {
        stopAnchorGlide();
      };
      const onUserKey = (ke: KeyboardEvent) => {
        if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(ke.key)) {
          stopAnchorGlide();
        }
      };

      window.addEventListener("wheel", onUserScroll, { passive: true });
      window.addEventListener("touchstart", onUserScroll, { passive: true });
      window.addEventListener("keydown", onUserKey, { passive: true });

      cancelActiveGlide = () => {
        window.removeEventListener("wheel", onUserScroll);
        window.removeEventListener("touchstart", onUserScroll);
        window.removeEventListener("keydown", onUserKey);
      };

      const tick = (time: number) => {
        if (!anchorLenis) return;
        anchorLenis.raf(time);
        ScrollTrigger.update();
        anchorRafId = requestAnimationFrame(tick);
      };
      anchorRafId = requestAnimationFrame(tick);

      lenis.resize();
      lenis.scrollTo(scrollTargetY, {
        duration: 1.6,
        easing: easeInOutCubic,
        onComplete: () => {
          stopAnchorGlide();
          applyArrival();
        },
      });
    };

    window.addEventListener("load", refresh, { once: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibilityChange);
    document.addEventListener("click", onAnchorClick);

    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(refresh);
    }

    teardownSharedListeners = () => {
      alive = false;
      stopAnchorGlide();
      window.removeEventListener("load", refresh);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("click", onAnchorClick);
      if (resizeTimer !== undefined) window.clearTimeout(resizeTimer);
    };
  }

  return () => {
    subscriberCount = Math.max(0, subscriberCount - 1);
    if (subscriberCount === 0 && teardownSharedListeners) {
      teardownSharedListeners();
      teardownSharedListeners = null;
    }
  };
}
