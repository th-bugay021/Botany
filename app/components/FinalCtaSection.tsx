"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { SiteMessages } from "../i18n/messages";
import {
  attachBackdropParallax,
  createSectionEntrance,
  registerScrollTriggerRefresh,
  useParallaxEnabled,
  usePrefersReducedMotion,
} from "../lib/scrollMotion";

gsap.registerPlugin(ScrollTrigger);

interface FinalCtaSectionProps {
  messages: SiteMessages;
}

/**
 * Fixed px sizes per breakpoint tier for decorative fronds behind the .glass-thick CTA panel.
 * Never scales continuously with viewport width.
 */
const CTA_FROND_SIZES = {
  desktopMinWidth: 640,
  desktop: { width: 176, height: 84 },
  mobile: { width: 132, height: 64 },
} as const;

export function FinalCtaSection({ messages }: FinalCtaSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const introRef = useRef<HTMLParagraphElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  const panelWrapRef = useRef<HTMLDivElement>(null);
  const actionsWrapRef = useRef<HTMLDivElement>(null);
  const blobPrimaryRef = useRef<HTMLDivElement>(null);
  const blobSecondaryRef = useRef<HTMLDivElement>(null);
  const leftFrondWrapRef = useRef<HTMLDivElement>(null);
  const rightFrondWrapRef = useRef<HTMLDivElement>(null);

  const reducedMotion = usePrefersReducedMotion();
  const parallaxEnabled = useParallaxEnabled(reducedMotion);
  const [isDesktopFrond, setIsDesktopFrond] = useState(true);

  useEffect(() => {
    const updateTier = () => {
      setIsDesktopFrond(window.innerWidth >= CTA_FROND_SIZES.desktopMinWidth);
    };
    updateTier();
    window.addEventListener("resize", updateTier);
    return () => window.removeEventListener("resize", updateTier);
  }, []);

  useEffect(() => registerScrollTriggerRefresh(), []);

  // CTA wrapper rises once (never animating .glass-thick directly); edge fronds drift in on scrub stopping before any text
  useEffect(() => {
    if (reducedMotion) return;

    const section = sectionRef.current;
    const panelWrap = panelWrapRef.current;
    const actionsWrap = actionsWrapRef.current;
    if (!section || !panelWrap) return;

    const ctx = gsap.context(() => {
      const leftWrap = leftFrondWrapRef.current;
      const rightWrap = rightFrondWrapRef.current;

      gsap.set(panelWrap, { y: 40, willChange: "transform" });
      if (actionsWrap) {
        gsap.set(actionsWrap, { opacity: 0, y: 28, willChange: "transform, opacity" });
      }

      if (parallaxEnabled) {
        if (leftWrap) {
          gsap.set(leftWrap, { willChange: "transform" });
          gsap.fromTo(
            leftWrap,
            { x: -52, y: 28 },
            {
              x: 0,
              y: -28,
              ease: "none",
              scrollTrigger: {
                trigger: section,
                start: "top bottom",
                end: "center 55%",
                scrub: 0.6,
              },
            }
          );
        }
        if (rightWrap) {
          gsap.set(rightWrap, { willChange: "transform" });
          gsap.fromTo(
            rightWrap,
            { x: 52, y: 28 },
            {
              x: 0,
              y: -28,
              ease: "none",
              scrollTrigger: {
                trigger: section,
                start: "top bottom",
                end: "center 55%",
                scrub: 0.6,
              },
            }
          );
        }

        attachBackdropParallax(section, [
          { el: blobPrimaryRef.current, travelPx: 20 },
          { el: blobSecondaryRef.current, travelPx: 36 },
        ]);
      }
    }, sectionRef);

    const cleanupEntrance = createSectionEntrance({
      sectionRef,
      headingRef,
      introRef,
      dividerRef,
      onEnter: (handoffDelaySec) => {
        ctx.add(() => {
          gsap.to(panelWrap, {
            y: 0,
            duration: 0.85,
            ease: "power3.out",
            clearProps: "willChange",
            overwrite: "auto",
          });
          if (actionsWrap) {
            gsap.to(actionsWrap, {
              opacity: 1,
              y: 0,
              duration: 0.78,
              delay: handoffDelaySec,
              ease: "power3.out",
              clearProps: "willChange",
              overwrite: "auto",
            });
          }
        });
      },
    });

    return () => {
      cleanupEntrance();
      ctx.revert();
    };
  }, [reducedMotion, parallaxEnabled]);

  const frondSize = isDesktopFrond ? CTA_FROND_SIZES.desktop : CTA_FROND_SIZES.mobile;
  const { finalCta } = messages;

  return (
    <section
      id="final-cta"
      ref={sectionRef}
      aria-labelledby="final-cta-heading"
      className="cta-section-backdrop scroll-mt-24 relative overflow-hidden py-20 sm:py-24"
    >
      <div
        ref={dividerRef}
        data-section-divider
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-5 top-0 mx-auto h-px max-w-5xl bg-border-strong sm:inset-x-8"
      />
      <div className="relative mx-auto max-w-5xl px-5 sm:px-8">
        <div className="relative">
          {/* Soft brand-green blobs & fixed-size fronds strictly behind the .glass-thick CTA panel */}
          <div className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden="true">
            <div
              ref={blobPrimaryRef}
              className="cta-blob-primary absolute -left-8 -top-6 h-64 w-64 rounded-full sm:h-80 sm:w-80"
            />
            <div
              ref={blobSecondaryRef}
              className="cta-blob-secondary absolute -right-8 -bottom-6 h-64 w-64 rounded-full sm:h-80 sm:w-80"
            />

            <div ref={leftFrondWrapRef} className="absolute -left-16 top-6">
              <svg
                width={frondSize.width}
                height={frondSize.height}
                viewBox="0 0 180 90"
                className="hero-specimen-frond hero-specimen-stroke opacity-55"
                style={{ transform: "rotate(-10deg)" }}
                fill="none"
              >
                <path
                  d="M8 72 C 44 58, 92 38, 168 22 C 122 52, 72 74, 14 82 Z"
                  strokeWidth="1.5"
                />
                <path d="M12 76 C 64 56, 114 40, 164 24" className="hero-specimen-vein" strokeWidth="1.2" />
              </svg>
            </div>

            <div ref={rightFrondWrapRef} className="absolute -right-16 bottom-4">
              <svg
                width={frondSize.width}
                height={frondSize.height}
                viewBox="0 0 180 90"
                className="hero-specimen-frond-back hero-specimen-stroke opacity-55"
                style={{ transform: "scaleX(-1) rotate(-14deg)" }}
                fill="none"
              >
                <path
                  d="M8 72 C 44 58, 92 38, 168 22 C 122 52, 72 74, 14 82 Z"
                  strokeWidth="1.5"
                />
                <path d="M12 76 C 64 56, 114 40, 164 24" className="hero-specimen-vein-back" strokeWidth="1.2" />
              </svg>
            </div>
          </div>

          <div ref={panelWrapRef} className="relative z-10">
            <div
              data-testid="final-cta-panel"
              className="glass-thick rounded-3xl px-6 py-10 sm:px-10 sm:py-12"
            >
              <div className="max-w-2xl">
                <h2
                  ref={headingRef}
                  id="final-cta-heading"
                  tabIndex={-1}
                  className="text-3xl font-bold tracking-tight text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-brand)] sm:text-4xl"
                >
                  {finalCta.heading}
                </h2>
                <p
                  ref={introRef}
                  data-section-intro
                  className="mt-3 max-w-[60ch] text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg"
                >
                  {finalCta.support}
                </p>

                <div ref={actionsWrapRef} data-final-cta-actions className="mt-7 flex flex-wrap items-center gap-3">
                  <a href="#how-it-works" className="btn-primary text-base">
                    {finalCta.primaryCta}
                  </a>
                  <a href="#safety-levels" className="btn-secondary-solid text-base">
                    {finalCta.secondaryCta}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
