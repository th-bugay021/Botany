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
import { SeverityBanner } from "./SeverityBanner";

gsap.registerPlugin(ScrollTrigger);

interface SampleResultSectionProps {
  messages: SiteMessages;
}

/**
 * Fixed px sizes per breakpoint tier for decorative fronds behind the glass card and callouts.
 * Never scales continuously with viewport width.
 */
const SAMPLE_FROND_SIZES = {
  desktopMinWidth: 640,
  desktop: { width: 176, height: 84 },
  mobile: { width: 132, height: 64 },
} as const;

export function SampleResultSection({ messages }: SampleResultSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const introRef = useRef<HTMLParagraphElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  const cardParallaxWrapRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const blobPrimaryRef = useRef<HTMLDivElement>(null);
  const blobSecondaryRef = useRef<HTMLDivElement>(null);
  const leftFrondWrapRef = useRef<HTMLDivElement>(null);
  const rightFrondWrapRef = useRef<HTMLDivElement>(null);

  const [sourcesOpen, setSourcesOpen] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const parallaxEnabled = useParallaxEnabled(reducedMotion);
  const [isDesktopFrond, setIsDesktopFrond] = useState(true);

  useEffect(() => {
    const updateTier = () => {
      setIsDesktopFrond(window.innerWidth >= SAMPLE_FROND_SIZES.desktopMinWidth);
    };
    updateTier();
    window.addEventListener("resize", updateTier);
    return () => window.removeEventListener("resize", updateTier);
  }, []);

  useEffect(() => registerScrollTriggerRefresh(), []);

  // Card parts build in order on entry (SeverityBanner first, JS-init opacity 0 -> 1); scrubbed parallax runs on outer wrapper only (never on .glass-thick itself)
  useEffect(() => {
    if (reducedMotion) return;

    const section = sectionRef.current;
    const card = cardRef.current;
    const parallaxWrap = cardParallaxWrapRef.current;
    if (!section || !card) return;

    const ctx = gsap.context(() => {
      const parts = Array.from(card.children);

      gsap.set(parts, { opacity: 0, y: 44, willChange: "transform, opacity" });

      if (parallaxEnabled) {
        if (parallaxWrap) {
          gsap.set(parallaxWrap, { willChange: "transform" });
          gsap.fromTo(
            parallaxWrap,
            { y: 32 },
            {
              y: -32,
              ease: "none",
              scrollTrigger: {
                trigger: section,
                start: "top bottom",
                end: "bottom top",
                scrub: 0.6,
              },
            }
          );
        }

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
        const parts = Array.from(card.children);
        const bannerPart = parts[0];
        const detailParts = parts.slice(1);
        ctx.add(() => {
          if (bannerPart) {
            gsap.to(bannerPart, {
              opacity: 1,
              y: 0,
              duration: 0.72,
              delay: handoffDelaySec,
              ease: "power3.out",
              clearProps: "willChange",
              overwrite: "auto",
            });
          }
          if (detailParts.length > 0) {
            gsap.to(detailParts, {
              opacity: 1,
              y: 0,
              duration: 0.72,
              stagger: 0.06,
              delay: handoffDelaySec + 0.08,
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

  const frondSize = isDesktopFrond ? SAMPLE_FROND_SIZES.desktop : SAMPLE_FROND_SIZES.mobile;
  const { sampleResult } = messages;

  return (
    <section
      id="sample-result"
      ref={sectionRef}
      aria-labelledby="sample-result-heading"
      className="sample-section-backdrop scroll-mt-24 relative overflow-hidden py-20 sm:py-28"
    >
      <div
        ref={dividerRef}
        data-section-divider
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-5 top-0 mx-auto h-px max-w-6xl bg-border-strong sm:inset-x-8"
      />
      <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
        <div className="max-w-2xl">
          <h2
            ref={headingRef}
            id="sample-result-heading"
            tabIndex={-1}
            className="text-3xl font-bold tracking-tight text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-brand)] sm:text-4xl"
          >
            {sampleResult.heading}
          </h2>
          <p
            ref={introRef}
            data-section-intro
            className="mt-4 max-w-[65ch] text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg"
          >
            {sampleResult.intro}
          </p>
        </div>

        {/* Preview area: blobs + fixed-size fronds live strictly behind the glass card and callouts, never behind heading text */}
        <div className="relative mt-10">
          <div className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden="true">
            <div
              ref={blobPrimaryRef}
              className="sample-blob-primary absolute -left-8 top-6 h-72 w-72 rounded-full sm:h-96 sm:w-96"
            />
            <div
              ref={blobSecondaryRef}
              className="sample-blob-secondary absolute -right-4 bottom-8 h-64 w-64 rounded-full sm:h-80 sm:w-80"
            />

            <div ref={leftFrondWrapRef} className="absolute -left-10 top-12">
              <svg
                width={frondSize.width}
                height={frondSize.height}
                viewBox="0 0 180 90"
                className="hero-specimen-frond hero-specimen-stroke opacity-60"
                style={{ transform: "rotate(-12deg)" }}
                fill="none"
              >
                <path
                  d="M8 72 C 44 58, 92 38, 168 22 C 122 52, 72 74, 14 82 Z"
                  strokeWidth="1.5"
                />
                <path d="M12 76 C 64 56, 114 40, 164 24" className="hero-specimen-vein" strokeWidth="1.2" />
              </svg>
            </div>

            <div ref={rightFrondWrapRef} className="absolute -right-8 bottom-16">
              <svg
                width={frondSize.width}
                height={frondSize.height}
                viewBox="0 0 180 90"
                className="hero-specimen-frond-back hero-specimen-stroke opacity-60"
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

          <div className="relative z-10 grid items-start gap-8 lg:grid-cols-[minmax(0,36rem)_minmax(0,22rem)] lg:justify-between lg:gap-10">
            {/* Outer non-glass parallax wrapper protects .glass-thick frame from compositor re-sampling */}
            <div
              ref={cardParallaxWrapRef}
              data-testid="sample-card-parallax"
              className="w-full max-w-xl"
            >
              <article
                ref={cardRef}
                data-testid="sample-result-card"
                aria-label={sampleResult.cardRegionLabel}
                className="glass-thick relative w-full space-y-3 rounded-3xl p-4 sm:p-5"
              >
              {/* 1. Safety banner (real SeverityBanner, opaque, first element in the card) */}
              <SeverityBanner
                severity="caution"
                audiences={[...sampleResult.banner.audiences]}
                copy={{
                  label: sampleResult.banner.label,
                  detail: sampleResult.banner.detail,
                }}
              />

              {/* 2. Identity and word-level confidence (no percentages) */}
              <section
                data-result-part="identity"
                aria-labelledby="sample-identity-heading"
                className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-4 sm:p-5"
              >
                <div data-testid="sample-badge" className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full border border-[var(--color-border-strong)] bg-[var(--color-brand-subtle)] px-3 py-0.5 text-sm font-semibold text-[var(--color-brand-text)]">
                    {sampleResult.badges.sample}
                  </span>
                  <span className="inline-flex items-center rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] px-3 py-0.5 text-sm font-semibold text-[var(--color-text)]">
                    {sampleResult.badges.unverified}
                  </span>
                </div>

                <h3
                  id="sample-identity-heading"
                  className="mt-3 text-xl font-bold tracking-tight text-[var(--color-text)]"
                >
                  {sampleResult.identity.commonName}
                </h3>
                <p className="text-base italic text-[var(--color-text-muted)]">
                  {sampleResult.identity.botanicalName}
                </p>

                <div className="mt-3">
                  <span className="inline-flex items-center rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] px-3 py-1 text-sm font-semibold text-[var(--color-text)]">
                    {sampleResult.identity.confidenceLevel}
                  </span>
                  <p className="mt-2 text-base leading-relaxed text-[var(--color-text-muted)]">
                    {sampleResult.identity.confidenceExplanation}
                  </p>
                </div>
              </section>

              {/* 3. Emergency block (opaque surface, strong border, never glass) */}
              <section
                data-result-part="emergency"
                data-testid="sample-emergency"
                aria-labelledby="sample-emergency-heading"
                className="rounded-2xl border-2 border-[var(--color-border-strong)] bg-[var(--color-surface)] p-4 sm:p-5"
              >
                <h3
                  id="sample-emergency-heading"
                  className="text-base font-bold text-[var(--color-text)]"
                >
                  {sampleResult.emergency.heading}
                </h3>
                <p className="mt-1.5 text-base font-semibold text-[var(--color-text)]">
                  {sampleResult.emergency.contactLabel}{" "}
                  <span className="font-mono">{sampleResult.emergency.phonePlaceholder}</span>
                </p>
                <p className="mt-1.5 text-base leading-relaxed text-[var(--color-text-muted)]">
                  {sampleResult.emergency.note}
                </p>
              </section>

              {/* 4. Lookalike warning */}
              <section
                data-result-part="lookalike"
                aria-labelledby="sample-lookalike-heading"
                className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-4 sm:p-5"
              >
                <h3
                  id="sample-lookalike-heading"
                  className="text-base font-bold text-[var(--color-text)]"
                >
                  {sampleResult.lookalike.heading}
                </h3>
                <p className="mt-1.5 text-base font-semibold text-[var(--color-text)]">
                  {sampleResult.lookalike.name}
                </p>
                <p className="mt-1.5 text-base leading-relaxed text-[var(--color-text-muted)]">
                  <strong className="font-semibold text-[var(--color-text)]">
                    {sampleResult.lookalike.howToTellApartLabel}
                  </strong>{" "}
                  {sampleResult.lookalike.difference}
                </p>
              </section>

              {/* 5. Effects on the body */}
              <section
                data-result-part="effects"
                aria-labelledby="sample-effects-heading"
                className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-4 sm:p-5"
              >
                <h3
                  id="sample-effects-heading"
                  className="text-base font-bold text-[var(--color-text)]"
                >
                  {sampleResult.effects.heading}
                </h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-base leading-relaxed text-[var(--color-text-muted)]">
                  {sampleResult.effects.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>

              {/* 6. Sources (collapsed by default, expandable, keyboard + SR friendly) */}
              <section
                data-result-part="sources"
                aria-labelledby="sample-sources-toggle"
                className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)]"
              >
                <button
                  id="sample-sources-toggle"
                  data-testid="sample-sources-toggle"
                  type="button"
                  aria-expanded={sourcesOpen}
                  aria-controls="sample-sources-panel"
                  onClick={() => setSourcesOpen((prev) => !prev)}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-base font-semibold text-[var(--color-text)] sm:px-5"
                >
                  <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span>{sampleResult.sources.buttonLabel}</span>
                    <span className="text-sm font-normal text-[var(--color-text-muted)]">
                      {sampleResult.sources.summaryCount}
                    </span>
                  </span>
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                      sourcesOpen ? "rotate-180" : "rotate-0"
                    }`}
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>

                <div
                  id="sample-sources-panel"
                  data-testid="sample-sources-panel"
                  hidden={!sourcesOpen}
                  className="border-t border-[var(--color-border)] px-4 pb-4 pt-3 sm:px-5"
                >
                  <p className="text-base leading-relaxed text-[var(--color-text-muted)]">
                    {sampleResult.sources.attributionNote}
                  </p>
                  <div className="mt-3 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] p-3.5">
                    <p className="text-base font-semibold text-[var(--color-text)]">
                      {sampleResult.sources.entryTitle}
                    </p>
                    <p className="mt-1 text-base leading-relaxed text-[var(--color-text-muted)]">
                      {sampleResult.sources.entryDetail}
                    </p>
                  </div>
                </div>
              </section>

              {/* 7. Standing disclaimer (opaque, never glass) */}
              <section
                data-result-part="disclaimer"
                data-testid="sample-disclaimer"
                aria-labelledby="sample-disclaimer-heading"
                className="rounded-2xl border-2 border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] p-4 sm:p-5"
              >
                <h3
                  id="sample-disclaimer-heading"
                  className="text-base font-bold text-[var(--color-text)]"
                >
                  {sampleResult.disclaimer.heading}
                </h3>
                <p className="mt-1 text-base leading-relaxed text-[var(--color-text)]">
                  {sampleResult.disclaimer.text}
                </p>
              </section>
            </article>
            </div>

            {/* Side note with three callouts pointing at the card (.glass-thick container, opaque inner rows) */}
            <aside
              aria-labelledby="sample-callouts-heading"
              className="glass-thick relative w-full rounded-3xl p-5 sm:p-6"
            >
              <h3
                id="sample-callouts-heading"
                className="text-lg font-bold text-[var(--color-text)]"
              >
                {sampleResult.calloutsHeading}
              </h3>

              <ol className="mt-4 space-y-3">
                {sampleResult.callouts.map((callout, index) => (
                  <li
                    key={callout.id}
                    className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-4"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--color-border-strong)] bg-[var(--color-brand-subtle)] text-[var(--color-brand-text)] lg:inline-flex"
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M19 12H5" />
                          <path d="M11 6l-6 6 6 6" />
                        </svg>
                      </span>
                      <span className="text-sm font-semibold text-[var(--color-brand-text)]">
                        {index + 1}.
                      </span>
                      <h4 className="text-base font-bold text-[var(--color-text)]">
                        {callout.title}
                      </h4>
                    </div>
                    <p className="mt-1.5 text-base leading-relaxed text-[var(--color-text-muted)]">
                      {callout.body}
                    </p>
                  </li>
                ))}
              </ol>
            </aside>
          </div>
        </div>
      </div>
    </section>
  );
}
