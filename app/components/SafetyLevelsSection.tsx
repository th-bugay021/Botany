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
import { SeverityBanner, type Severity } from "./SeverityBanner";

gsap.registerPlugin(ScrollTrigger);

interface SafetyLevelsSectionProps {
  messages: SiteMessages;
}

/**
 * Fixed px sizes per breakpoint tier for decorative fronds behind the explanation cards.
 * Never scales continuously with viewport width.
 */
const SAFETY_FROND_SIZES = {
  desktopMinWidth: 640,
  desktop: { width: 176, height: 84 },
  mobile: { width: 132, height: 64 },
} as const;

const SEVERITY_ORDER: readonly Severity[] = ["toxic", "caution", "low", "unknown"];

export function SafetyLevelsSection({ messages }: SafetyLevelsSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const introRef = useRef<HTMLParagraphElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  const bannerItemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const calloutWrapRefs = useRef<(HTMLDivElement | null)[]>([]);
  const blobPrimaryRef = useRef<HTMLDivElement>(null);
  const blobSecondaryRef = useRef<HTMLDivElement>(null);
  const leftFrondWrapRef = useRef<HTMLDivElement>(null);
  const rightFrondWrapRef = useRef<HTMLDivElement>(null);

  const reducedMotion = usePrefersReducedMotion();
  const parallaxEnabled = useParallaxEnabled(reducedMotion);
  const [isDesktopFrond, setIsDesktopFrond] = useState(true);

  useEffect(() => {
    const updateTier = () => {
      setIsDesktopFrond(window.innerWidth >= SAFETY_FROND_SIZES.desktopMinWidth);
    };
    updateTier();
    window.addEventListener("resize", updateTier);
    return () => window.removeEventListener("resize", updateTier);
  }, []);

  useEffect(() => registerScrollTriggerRefresh(), []);

  // Banners start opacity 0 + x offset via JS (never CSS), slide once on entry, then stay still; glass callouts animate wrappers only
  useEffect(() => {
    if (reducedMotion) return;

    const section = sectionRef.current;
    if (!section) return;

    const ctx = gsap.context(() => {
      const items = bannerItemRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
      const callouts = calloutWrapRefs.current.filter((el): el is HTMLDivElement => Boolean(el));

      gsap.set(items, { opacity: 0, x: -48, willChange: "transform, opacity" });
      gsap.set(callouts, { opacity: 0, y: 48, willChange: "transform, opacity" });

      if (callouts.length > 0) {
        ScrollTrigger.create({
          trigger: callouts[0],
          start: "top 85%",
          once: true,
          onEnter: () => {
            gsap.to(callouts, {
              opacity: 1,
              y: 0,
              duration: 0.78,
              stagger: 0.1,
              ease: "power3.out",
              clearProps: "willChange",
              overwrite: "auto",
            });
          },
        });
      }

      if (parallaxEnabled) {
        attachBackdropParallax(section, [
          { el: blobPrimaryRef.current, travelPx: 20 },
          { el: blobSecondaryRef.current, travelPx: 36 },
          { el: leftFrondWrapRef.current, travelPx: 50 },
          { el: rightFrondWrapRef.current, travelPx: 50 },
        ]);
      }
    }, sectionRef);

    const cleanupEntrance = createSectionEntrance({
      sectionRef,
      headingRef,
      introRef,
      dividerRef,
      onEnter: (handoffDelaySec) => {
        const items = bannerItemRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
        ctx.add(() => {
          gsap.to(items, {
            opacity: 1,
            x: 0,
            duration: 0.76,
            stagger: 0.09,
            delay: handoffDelaySec,
            ease: "power3.out",
            clearProps: "willChange",
            overwrite: "auto",
          });
        });
      },
    });

    return () => {
      cleanupEntrance();
      ctx.revert();
    };
  }, [reducedMotion, parallaxEnabled]);

  const frondSize = isDesktopFrond ? SAFETY_FROND_SIZES.desktop : SAFETY_FROND_SIZES.mobile;
  const { safetyLevels } = messages;

  return (
    <section
      id="safety-levels"
      ref={sectionRef}
      aria-labelledby="safety-levels-heading"
      className="safety-section-backdrop scroll-mt-24 relative overflow-hidden py-20 sm:py-28"
    >
      <div
        ref={dividerRef}
        data-section-divider
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 mx-auto h-px max-w-5xl bg-border-strong sm:inset-x-6"
      />
      <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6">
        {/* Heading + intro on clean section background (no blobs or fronds behind body text) */}
        <div className="max-w-xl">
          <h2
            ref={headingRef}
            id="safety-levels-heading"
            tabIndex={-1}
            className="text-2xl font-bold tracking-tight text-text focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-brand)] sm:text-4xl"
          >
            {safetyLevels.heading}
          </h2>
          <p
            ref={introRef}
            data-section-intro
            className="mt-3 max-w-[60ch] text-base leading-relaxed text-text-muted sm:text-lg"
          >
            {safetyLevels.intro}
          </p>
        </div>

        {/* Opaque surface container around the 4 banners (ensures >= 3:1 edge contrast in light & dark, never glass) */}
        <div
          className="mt-10 rounded-3xl border border-border-strong bg-surface p-4 sm:p-6"
          aria-label={safetyLevels.bannerGroupLabel}
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {SEVERITY_ORDER.map((severity, index) => {
              const bannerData = safetyLevels.banners[severity];
              const audiences =
                "audiences" in bannerData ? [...bannerData.audiences] : undefined;

              return (
                <div
                  key={severity}
                  ref={(el) => {
                    bannerItemRefs.current[index] = el;
                  }}
                  className="flex flex-col gap-2.5 rounded-2xl border border-border bg-surface-sunken p-3.5 sm:p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center rounded-full border border-border-strong bg-surface px-2.5 py-0.5 text-sm font-semibold text-text">
                      {safetyLevels.sampleBadge}
                    </span>
                  </div>

                  {/* Real untouched SeverityBanner component (opaque) */}
                  <SeverityBanner
                    severity={severity}
                    audiences={audiences}
                    copy={{
                      label: bannerData.label,
                      detail: bannerData.detail,
                    }}
                  />

                  <p className="text-base leading-relaxed text-text">
                    {bannerData.meaning}
                  </p>

                  {/* Three-signal callout labeled directly beneath the first banner (outside SeverityBanner) */}
                  {severity === "toxic" && (
                    <div className="mt-1 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-text">
                      <p className="font-semibold text-text">
                        {safetyLevels.signalAnatomy.heading}
                      </p>
                      <ul className="mt-1.5 flex flex-wrap gap-2 p-0 list-none">
                        <li className="rounded-full border border-border-strong bg-surface-sunken px-2.5 py-0.5 font-medium">
                          {safetyLevels.signalAnatomy.iconLabel}
                        </li>
                        <li className="rounded-full border border-border-strong bg-surface-sunken px-2.5 py-0.5 font-medium">
                          {safetyLevels.signalAnatomy.textLabel}
                        </li>
                        <li className="rounded-full border border-border-strong bg-surface-sunken px-2.5 py-0.5 font-medium">
                          {safetyLevels.signalAnatomy.edgeLabel}
                        </li>
                      </ul>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Explanation cards (.glass-thick) with blobs & fixed-size fronds positioned behind them */}
        <div className="relative mt-10">
          <div className="pointer-events-none absolute -inset-x-10 -inset-y-8" aria-hidden="true">
            <div
              ref={blobPrimaryRef}
              className="safety-blob-primary absolute left-[6%] top-0 h-[18rem] w-[18rem] rounded-full"
            />
            <div
              ref={blobSecondaryRef}
              className="safety-blob-secondary absolute right-[6%] bottom-0 h-[18rem] w-[18rem] rounded-full"
            />

            <div ref={leftFrondWrapRef} className="absolute -left-2 top-6">
              <svg
                width={frondSize.width}
                height={frondSize.height}
                viewBox="0 0 176 84"
                className="opacity-40"
                fill="none"
              >
                <path
                  d="M4 60 C54 24, 114 10, 170 22 C126 58, 62 74, 4 60 Z"
                  className="hero-specimen-frond"
                  strokeWidth="1.6"
                />
              </svg>
            </div>
            <div ref={rightFrondWrapRef} className="absolute -right-2 bottom-4">
              <svg
                width={frondSize.width}
                height={frondSize.height}
                viewBox="0 0 176 84"
                className="opacity-40"
                fill="none"
                style={{ transform: "scaleX(-1)" }}
              >
                <path
                  d="M4 60 C54 24, 114 10, 170 22 C126 58, 62 74, 4 60 Z"
                  className="hero-specimen-frond"
                  strokeWidth="1.6"
                />
              </svg>
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div
              ref={(el) => {
                calloutWrapRefs.current[0] = el;
              }}
            >
              <article className="glass-thick h-full p-5 sm:p-6">
                <h3 className="text-lg font-bold text-text sm:text-xl">
                  {safetyLevels.callouts.notColorAlone.title}
                </h3>
                <p className="mt-2 max-w-[55ch] text-base leading-relaxed text-text-muted">
                  {safetyLevels.callouts.notColorAlone.body}
                </p>
              </article>
            </div>

            <div
              ref={(el) => {
                calloutWrapRefs.current[1] = el;
              }}
            >
              <article className="glass-thick h-full p-5 sm:p-6">
                <h3 className="text-lg font-bold text-text sm:text-xl">
                  {safetyLevels.callouts.unknownNeutral.title}
                </h3>
                <p className="mt-2 max-w-[55ch] text-base leading-relaxed text-text-muted">
                  {safetyLevels.callouts.unknownNeutral.body}
                </p>
              </article>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
