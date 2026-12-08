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

interface GlobalSectionProps {
  messages: SiteMessages;
}

/**
 * Fixed px sizes per breakpoint tier for decorative fronds and abstract globe behind the .glass-thick cards.
 * Never scales continuously with viewport width.
 */
const GLOBAL_DECOR_SIZES = {
  desktopMinWidth: 640,
  frondDesktop: { width: 176, height: 84 },
  frondMobile: { width: 132, height: 64 },
  globeDesktop: { width: 320, height: 320 },
  globeMobile: { width: 220, height: 220 },
} as const;

function GlobalPillarIcon({
  id,
  label,
}: {
  id: "language" | "aliases" | "emergency";
  label: string;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] text-[var(--color-brand-text)]"
    >
      {/* PLACEHOLDER icon: token-colored vector graphic */}
      {id === "language" && (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle
            cx="12"
            cy="12"
            r="8.5"
            fill="var(--color-brand-subtle)"
            stroke="var(--color-brand-text)"
            strokeWidth="1.6"
          />
          <ellipse cx="12" cy="12" rx="4" ry="8.5" stroke="var(--color-brand-text)" strokeWidth="1.4" />
          <path d="M4 12h16" stroke="var(--color-brand-text)" strokeWidth="1.4" />
        </svg>
      )}
      {id === "aliases" && (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4 7.5A2.5 2.5 0 0 1 6.5 5h6.6l6.4 6.4a2 2 0 0 1 0 2.8l-4.3 4.3a2 2 0 0 1-2.8 0L4 10.1V7.5Z"
            fill="var(--color-brand-subtle)"
            stroke="var(--color-brand-text)"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="8.5" cy="9.5" r="1.3" fill="var(--color-brand-text)" />
        </svg>
      )}
      {id === "emergency" && (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 3.5 5 6.5v5.3c0 4.4 2.9 8.2 7 9.4 4.1-1.2 7-5 7-9.4V6.5l-7-3Z"
            fill="var(--color-brand-subtle)"
            stroke="var(--color-brand-text)"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M12 9v6M9 12h6"
            stroke="var(--color-brand-text)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
}

function LanguageStatusIcon({ status }: { status: "available" | "comingSoon" }) {
  return status === "available" ? (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="10" cy="10" r="7.5" stroke="var(--color-brand-text)" strokeWidth="1.6" />
      <ellipse cx="10" cy="10" rx="3.4" ry="7.5" stroke="var(--color-brand-text)" strokeWidth="1.3" />
      <path d="M3 10h14" stroke="var(--color-brand-text)" strokeWidth="1.3" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="shrink-0">
      <circle
        cx="10"
        cy="10"
        r="7.5"
        stroke="var(--color-border-strong)"
        strokeWidth="1.6"
        strokeDasharray="3 2.5"
      />
      <path d="M10 6.2v4l2.5 1.5" stroke="var(--color-text-muted)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function GlobalSection({ messages }: GlobalSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const introRef = useRef<HTMLParagraphElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  const blockWrapRefs = useRef<(HTMLDivElement | null)[]>([]);
  const chipRefs = useRef<(HTMLLIElement | null)[]>([]);
  const globeWrapRef = useRef<HTMLDivElement>(null);
  const blobPrimaryRef = useRef<HTMLDivElement>(null);
  const blobSecondaryRef = useRef<HTMLDivElement>(null);
  const leftFrondWrapRef = useRef<HTMLDivElement>(null);
  const rightFrondWrapRef = useRef<HTMLDivElement>(null);

  const reducedMotion = usePrefersReducedMotion();
  const parallaxEnabled = useParallaxEnabled(reducedMotion);
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    const updateTier = () => {
      setIsDesktop(window.innerWidth >= GLOBAL_DECOR_SIZES.desktopMinWidth);
    };
    updateTier();
    window.addEventListener("resize", updateTier);
    return () => window.removeEventListener("resize", updateTier);
  }, []);

  useEffect(() => registerScrollTriggerRefresh(), []);

  // Cards reveal via outer wrappers; language chips start scale 0.85, opacity 0, y 24px; globe drifts slowly on scrub
  useEffect(() => {
    if (reducedMotion) return;

    const section = sectionRef.current;
    if (!section) return;

    const ctx = gsap.context(() => {
      const cards = blockWrapRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
      const chips = chipRefs.current.filter((el): el is HTMLLIElement => Boolean(el));

      gsap.set(cards, { opacity: 0, y: 52, willChange: "transform, opacity" });
      gsap.set(chips, { opacity: 0, y: 24, scale: 0.85, willChange: "transform, opacity" });

      if (parallaxEnabled) {
        if (globeWrapRef.current) {
          gsap.set(globeWrapRef.current, { willChange: "transform" });
          gsap.fromTo(
            globeWrapRef.current,
            { x: -24, y: -32, rotation: -8 },
            {
              x: 24,
              y: 32,
              rotation: 8,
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
        const cards = blockWrapRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
        const chips = chipRefs.current.filter((el): el is HTMLLIElement => Boolean(el));
        ctx.add(() => {
          gsap.to(cards, {
            opacity: 1,
            y: 0,
            duration: 0.78,
            stagger: 0.1,
            delay: handoffDelaySec,
            ease: "power3.out",
            clearProps: "willChange",
            overwrite: "auto",
          });
          if (chips.length > 0) {
            gsap.to(chips, {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.72,
              stagger: 0.08,
              delay: handoffDelaySec + 0.12,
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

  const frondSize = isDesktop ? GLOBAL_DECOR_SIZES.frondDesktop : GLOBAL_DECOR_SIZES.frondMobile;
  const globeSize = isDesktop ? GLOBAL_DECOR_SIZES.globeDesktop : GLOBAL_DECOR_SIZES.globeMobile;
  const { global: globalCopy } = messages;

  return (
    <section
      id="global"
      ref={sectionRef}
      aria-labelledby="global-heading"
      className="global-section-backdrop scroll-mt-24 relative overflow-hidden py-20 sm:py-28"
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
            id="global-heading"
            tabIndex={-1}
            className="text-3xl font-bold tracking-tight text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-brand)] sm:text-4xl"
          >
            {globalCopy.heading}
          </h2>
          <p
            ref={introRef}
            data-section-intro
            className="mt-4 max-w-[65ch] text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg"
          >
            {globalCopy.intro}
          </p>
        </div>

        {/* Three glass-thick cards with fixed-size abstract globe motif, blobs & fronds strictly behind them */}
        <div className="relative mt-10">
          <div className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden="true">
            <div
              ref={blobPrimaryRef}
              className="global-blob-primary absolute -left-8 top-0 h-64 w-64 rounded-full sm:h-80 sm:w-80"
            />
            <div
              ref={blobSecondaryRef}
              className="global-blob-secondary absolute -right-8 bottom-0 h-64 w-64 rounded-full sm:h-80 sm:w-80"
            />

            {/* PLACEHOLDER abstract globe motif (token-colored strokes only, fixed px size per tier) */}
            <div
              ref={globeWrapRef}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            >
              <svg
                width={globeSize.width}
                height={globeSize.height}
                viewBox="0 0 320 320"
                className="opacity-40"
                fill="none"
              >
                <circle cx="160" cy="160" r="136" stroke="var(--color-brand)" strokeWidth="1.5" strokeDasharray="6 6" />
                <circle cx="160" cy="160" r="98" stroke="var(--color-border-strong)" strokeWidth="1.2" />
                <ellipse cx="160" cy="160" rx="58" ry="136" stroke="var(--color-brand)" strokeWidth="1.2" />
                <ellipse cx="160" cy="160" rx="110" ry="136" stroke="var(--color-border-strong)" strokeWidth="1.1" />
                <path d="M24 160h272M42 104h236M42 216h236" stroke="var(--color-border-strong)" strokeWidth="1.1" />
              </svg>
            </div>

            <div ref={leftFrondWrapRef} className="absolute -left-10 top-6">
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

            <div ref={rightFrondWrapRef} className="absolute -right-10 bottom-4">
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

          <div className="relative z-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {globalCopy.blocks.map((block, index) => {
              const isMixedBuilt = block.id === "language";
              return (
                <div
                  key={block.id}
                  ref={(el) => {
                    blockWrapRefs.current[index] = el;
                  }}
                  data-global-card={block.id}
                >
                  <article className="glass-thick flex h-full flex-col rounded-3xl p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <GlobalPillarIcon id={block.id} label={block.iconLabel} />
                      <span
                        className={
                          isMixedBuilt
                            ? "inline-flex items-center rounded-full border border-[var(--color-brand)] bg-[var(--color-brand-subtle)] px-3 py-1 text-xs font-bold text-[var(--color-brand-text)]"
                            : "inline-flex items-center rounded-full border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] px-3 py-1 text-xs font-bold text-[var(--color-text)]"
                        }
                      >
                        {block.status}
                      </span>
                    </div>
                    <h3 className="mt-4 text-xl font-bold leading-snug text-[var(--color-text)]">
                      {block.title}
                    </h3>
                    <p className="mt-2 text-base leading-relaxed text-[var(--color-text-muted)]">
                      {block.body}
                    </p>
                  </article>
                </div>
              );
            })}
          </div>
        </div>

        {/* Language availability chips on plain token surfaces (no glass, no severity tokens) */}
        <div className="relative z-10 mt-10">
          <h3 className="text-lg font-bold text-[var(--color-text)]">
            {globalCopy.languagesHeading}
          </h3>
          <ul
            data-testid="global-language-chips"
            className="mt-4 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-4"
          >
            {globalCopy.languages.map((lang, langIndex) => {
              const isAvailable = lang.status === "available";
              return (
                <li
                  key={lang.id}
                  ref={(el) => {
                    chipRefs.current[langIndex] = el;
                  }}
                  data-language-chip={lang.id}
                  className={
                    isAvailable
                      ? "flex flex-col justify-between gap-2.5 rounded-2xl border-2 border-[var(--color-brand)] bg-[var(--color-surface)] p-4"
                      : "flex flex-col justify-between gap-2.5 rounded-2xl border-2 border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] p-4"
                  }
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <LanguageStatusIcon status={lang.status} />
                    <span
                      className={
                        isAvailable
                          ? "shrink-0 rounded-full border border-[var(--color-brand)] bg-[var(--color-brand-subtle)] px-2.5 py-0.5 text-xs font-bold text-[var(--color-brand-text)]"
                          : "shrink-0 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-0.5 text-xs font-bold text-[var(--color-text)]"
                      }
                    >
                      {lang.statusText}
                    </span>
                  </div>
                  <span className="text-base font-bold leading-snug text-[var(--color-text)]">
                    {lang.label}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Opaque regional disclaimer note */}
        <p
          data-testid="global-closing-note"
          className="relative z-10 mt-8 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-5 py-4 text-base font-medium leading-relaxed text-[var(--color-text)]"
        >
          {globalCopy.closingNote}
        </p>
      </div>
    </section>
  );
}
