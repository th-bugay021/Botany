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

interface HowItWorksSectionProps {
  messages: SiteMessages;
}

/**
 * Fixed px sizes per breakpoint tier for decorative fronds behind the cards.
 * Never scales continuously with viewport width.
 */
const HOW_FROND_SIZES = {
  desktopMinWidth: 640,
  desktop: { width: 176, height: 84 },
  mobile: { width: 132, height: 64 },
} as const;

/**
 * Small token-colored placeholder illustration per step.
 * Marked PLACEHOLDER until final botanical/UI spot illustrations are supplied.
 */
function StepPlaceholderIllustration({
  stepIndex,
  label,
}: {
  stepIndex: number;
  label: string;
}) {
  return (
    <div
      data-how-visual
      className="mt-4 flex h-24 w-full items-center justify-center rounded-2xl border border-border bg-surface-sunken px-4"
      role="img"
      aria-label={label}
    >
      {/* PLACEHOLDER illustration: simple botanical/UI vector shapes using tokens only */}
      {stepIndex === 0 && (
        <svg viewBox="0 0 180 72" className="h-16 w-auto" fill="none" aria-hidden="true">
          {/* Camera frame corners */}
          <path d="M26 20V12h12M154 20V12h-12M26 52v8h12M154 52v8h-12" className="hero-specimen-stroke" strokeWidth="2.2" strokeLinecap="round" />
          {/* Leaf subject */}
          <path d="M90 56V26" className="hero-specimen-stroke" strokeWidth="2" strokeLinecap="round" />
          <path d="M90 48 C72 44, 62 32, 64 18 C78 20, 88 30, 90 48 Z" className="hero-specimen-fill hero-specimen-stroke" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M90 44 C108 40, 118 28, 116 14 C102 16, 92 26, 90 44 Z" className="hero-specimen-fill hero-specimen-stroke" strokeWidth="1.8" strokeLinejoin="round" />
          {/* 1-3 shot markers */}
          <circle cx="74" cy="64" r="3" fill="var(--color-brand)" />
          <circle cx="90" cy="64" r="3" fill="var(--color-brand)" opacity="0.6" />
          <circle cx="106" cy="64" r="3" fill="var(--color-brand)" opacity="0.35" />
        </svg>
      )}
      {stepIndex === 1 && (
        <svg viewBox="0 0 180 72" className="h-16 w-auto" fill="none" aria-hidden="true">
          {/* Primary match row */}
          <rect x="20" y="10" width="140" height="22" rx="8" fill="var(--color-surface)" stroke="var(--color-border-strong)" strokeWidth="1.5" />
          <circle cx="34" cy="21" r="6" className="hero-specimen-fill hero-specimen-stroke" strokeWidth="1.5" />
          <rect x="48" y="17" width="66" height="8" rx="4" fill="var(--color-brand)" />
          {/* Lookalike comparison row */}
          <rect x="20" y="40" width="140" height="22" rx="8" fill="var(--color-surface)" stroke="var(--color-border)" strokeWidth="1.5" />
          <circle cx="34" cy="51" r="6" className="hero-specimen-frond-back" strokeWidth="1.5" />
          <rect x="48" y="47" width="44" height="8" rx="4" fill="var(--color-border-strong)" />
        </svg>
      )}
      {stepIndex === 2 && (
        <svg viewBox="0 0 180 72" className="h-16 w-auto" fill="none" aria-hidden="true">
          {/* Priority safety banner silhouette */}
          <rect x="22" y="10" width="136" height="24" rx="8" fill="var(--color-brand-subtle)" stroke="var(--color-brand-text)" strokeWidth="1.8" />
          <path d="M38 17l-5.5 9.5h11L38 17Z" stroke="var(--color-brand-text)" strokeWidth="1.7" strokeLinejoin="round" />
          <rect x="52" y="19" width="82" height="6" rx="3" fill="var(--color-brand-text)" />
          {/* Identity & details beneath */}
          <rect x="22" y="42" width="136" height="20" rx="7" fill="var(--color-surface)" stroke="var(--color-border)" strokeWidth="1.5" />
          <rect x="34" y="49" width="64" height="6" rx="3" fill="var(--color-border-strong)" />
        </svg>
      )}
    </div>
  );
}

export function HowItWorksSection({ messages }: HowItWorksSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const introRef = useRef<HTMLParagraphElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  const lineDesktopRef = useRef<HTMLDivElement>(null);
  const lineMobileRef = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const blobPrimaryRef = useRef<HTMLDivElement>(null);
  const blobSecondaryRef = useRef<HTMLDivElement>(null);
  const leftFrondWrapRef = useRef<HTMLDivElement>(null);
  const rightFrondWrapRef = useRef<HTMLDivElement>(null);

  const reducedMotion = usePrefersReducedMotion();
  const parallaxEnabled = useParallaxEnabled(reducedMotion);
  const [isDesktopFrond, setIsDesktopFrond] = useState(true);

  useEffect(() => {
    const updateTier = () => {
      setIsDesktopFrond(window.innerWidth >= HOW_FROND_SIZES.desktopMinWidth);
    };
    updateTier();
    window.addEventListener("resize", updateTier);
    return () => window.removeEventListener("resize", updateTier);
  }, []);

  useEffect(() => registerScrollTriggerRefresh(), []);

  // ScrollTrigger: line draws on scrub; steps reveal once in order (wrapper, never glass directly); numbers & icons settle in
  useEffect(() => {
    if (reducedMotion) return;

    const section = sectionRef.current;
    if (!section) return;

    const steps = stepRefs.current.filter((el): el is HTMLLIElement => Boolean(el));
    const numbers = section.querySelectorAll("[data-how-number]");
    const visuals = section.querySelectorAll("[data-how-visual]");

    const ctx = gsap.context(() => {
      const desktopLine = lineDesktopRef.current;
      const mobileLine = lineMobileRef.current;

      const lineTl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: "top 85%",
          end: "bottom 75%",
          scrub: 0.4,
        },
      });

      if (desktopLine) {
        lineTl.fromTo(desktopLine, { scaleX: 0 }, { scaleX: 1, ease: "none", duration: 1 }, 0);
      }
      if (mobileLine) {
        lineTl.fromTo(mobileLine, { scaleY: 0 }, { scaleY: 1, ease: "none", duration: 1 }, 0);
      }

      gsap.set(steps, { opacity: 0, y: 52, willChange: "transform, opacity" });
      gsap.set(numbers, { opacity: 0, y: 18, scale: 0.85, willChange: "transform, opacity" });
      gsap.set(visuals, { opacity: 0, y: 18, scale: 0.85, willChange: "transform, opacity" });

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
        ctx.add(() => {
          gsap.to(steps, {
            opacity: 1,
            y: 0,
            duration: 0.78,
            stagger: 0.1,
            delay: handoffDelaySec,
            ease: "power3.out",
            clearProps: "willChange",
            overwrite: "auto",
          });
          gsap.to(numbers, {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.72,
            stagger: 0.1,
            delay: handoffDelaySec + 0.08,
            ease: "power3.out",
            clearProps: "willChange",
            overwrite: "auto",
          });
          gsap.to(visuals, {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.74,
            stagger: 0.1,
            delay: handoffDelaySec + 0.1,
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

  const frondSize = isDesktopFrond ? HOW_FROND_SIZES.desktop : HOW_FROND_SIZES.mobile;

  return (
    <section
      id="how-it-works"
      ref={sectionRef}
      aria-labelledby="how-it-works-heading"
      className="how-section-backdrop scroll-mt-24 relative overflow-hidden py-20 sm:py-28"
    >
      {/* Soft brand-green blobs & fixed-size fronds behind cards (clear of section heading/intro) */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div
          ref={blobPrimaryRef}
          className="how-blob-primary absolute left-[6%] top-[34%] h-[22rem] w-[22rem] rounded-full"
        />
        <div
          ref={blobSecondaryRef}
          className="how-blob-secondary absolute right-[8%] bottom-[8%] h-[24rem] w-[24rem] rounded-full"
        />

        {/* Fixed-size outer edge fronds positioned strictly below heading/intro behind the card edges */}
        <div ref={leftFrondWrapRef} className="absolute -left-8 top-[58%]">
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
        <div ref={rightFrondWrapRef} className="absolute -right-8 bottom-[12%]">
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

      <div
        ref={dividerRef}
        data-section-divider
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 mx-auto h-px max-w-5xl bg-border-strong sm:inset-x-6"
      />

      <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6">
        <div className="max-w-xl">
          <h2
            ref={headingRef}
            id="how-it-works-heading"
            tabIndex={-1}
            className="text-2xl font-bold tracking-tight text-text focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-brand)] sm:text-4xl"
          >
            {messages.howItWorks.heading}
          </h2>
          <p
            ref={introRef}
            data-section-intro
            className="mt-3 max-w-[60ch] text-base leading-relaxed text-text-muted sm:text-lg"
          >
            {messages.howItWorks.intro}
          </p>
        </div>

        {/* 3-step sequence with connecting line */}
        <div className="relative mt-12">
          {/* Desktop horizontal connecting line (spans between step 1 and step 3 badges) */}
          <div
            className="how-connector-track pointer-events-none absolute left-[16.666%] right-[16.666%] top-[22px] hidden h-0.5 lg:block"
            aria-hidden="true"
          >
            <div
              ref={lineDesktopRef}
              className="how-connector-fill h-full w-full origin-left"
            />
          </div>

          {/* Mobile/tablet vertical connecting line */}
          <div
            className="how-connector-track pointer-events-none absolute bottom-10 left-[21px] top-[22px] w-0.5 lg:hidden"
            aria-hidden="true"
          >
            <div
              ref={lineMobileRef}
              className="how-connector-fill h-full w-full origin-top"
            />
          </div>

          <ol className="relative m-0 grid list-none grid-cols-1 gap-8 p-0 lg:grid-cols-3 lg:gap-6">
            {messages.howItWorks.steps.map((step, index) => (
              <li
                key={step.number}
                ref={(el) => {
                  stepRefs.current[index] = el;
                }}
                className="relative flex flex-row items-start gap-4 lg:flex-col lg:items-stretch lg:gap-5"
              >
                {/* Opaque step number badge (never nested inside glass) */}
                <div className="relative z-10 flex shrink-0 items-center lg:justify-center">
                  <span
                    data-how-number
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-bg bg-brand text-base font-bold text-on-brand"
                  >
                    {step.number}
                  </span>
                </div>

                {/* Step card using .glass-thick (holds heading, muted body text, and placeholder visual) */}
                <article className="glass-thick flex-1 p-5 sm:p-6">
                  <h3 className="text-lg font-bold leading-snug text-text sm:text-xl">
                    {step.title}
                  </h3>
                  <p className="mt-2 max-w-[55ch] text-base leading-relaxed text-text-muted">
                    {step.description}
                  </p>
                  <StepPlaceholderIllustration
                    stepIndex={index}
                    label={step.placeholderLabel}
                  />
                </article>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
