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

interface HonestByDesignSectionProps {
  messages: SiteMessages;
}

/**
 * Fixed px sizes per breakpoint tier for decorative fronds behind the .glass-thick cards.
 * Never scales continuously with viewport width.
 */
const HONEST_FROND_SIZES = {
  desktopMinWidth: 640,
  desktop: { width: 176, height: 84 },
  mobile: { width: 132, height: 64 },
} as const;

function PillarPlaceholderIcon({
  id,
  label,
}: {
  id: "confidence" | "lookalikes" | "sources";
  label: string;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] text-[var(--color-brand-text)]"
    >
      {/* PLACEHOLDER icon: token-colored vector graphic */}
      {id === "confidence" && (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="14" width="4" height="6" rx="1.5" fill="var(--color-brand)" />
          <rect x="10" y="9" width="4" height="11" rx="1.5" fill="var(--color-brand)" />
          <rect
            x="16"
            y="4"
            width="4"
            height="16"
            rx="1.5"
            fill="var(--color-brand-subtle)"
            stroke="var(--color-brand-text)"
            strokeWidth="1.6"
          />
        </svg>
      )}
      {id === "lookalikes" && (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4.5 15.5C4.5 9.5 8.5 5 14 4.5C13.5 10 9.5 14.5 4.5 15.5Z"
            fill="var(--color-brand-subtle)"
            stroke="var(--color-brand-text)"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M10.5 19.5C10.5 14 14 10 19.5 9.5C19 14.8 15.5 18.8 10.5 19.5Z"
            fill="var(--color-surface)"
            stroke="var(--color-border-strong)"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {id === "sources" && (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z"
            fill="var(--color-brand-subtle)"
            stroke="var(--color-brand-text)"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5A2.5 2.5 0 0 1 20 22V5.5Z"
            fill="var(--color-surface)"
            stroke="var(--color-brand-text)"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M14.5 8.5h3M14.5 12h3" stroke="var(--color-brand-text)" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}

function ConfidenceLevelIcon({ level }: { level: "high" | "medium" | "low" }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect
        x="2"
        y="12"
        width="4"
        height="6"
        rx="1"
        fill={level === "low" ? "var(--color-text)" : "var(--color-brand)"}
      />
      <rect
        x="8"
        y="8"
        width="4"
        height="10"
        rx="1"
        fill={level === "low" ? "transparent" : "var(--color-brand)"}
        stroke={level === "low" ? "var(--color-border-strong)" : "none"}
        strokeWidth="1.4"
      />
      <rect
        x="14"
        y="4"
        width="4"
        height="14"
        rx="1"
        fill={level === "high" ? "var(--color-brand)" : "transparent"}
        stroke={level === "high" ? "none" : "var(--color-border-strong)"}
        strokeWidth="1.4"
      />
    </svg>
  );
}

export function HonestByDesignSection({ messages }: HonestByDesignSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const introRef = useRef<HTMLParagraphElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  const blockWrapRefs = useRef<(HTMLDivElement | null)[]>([]);
  const chipRefs = useRef<(HTMLDivElement | null)[]>([]);
  const blobPrimaryRef = useRef<HTMLDivElement>(null);
  const blobSecondaryRef = useRef<HTMLDivElement>(null);
  const leftFrondWrapRef = useRef<HTMLDivElement>(null);
  const rightFrondWrapRef = useRef<HTMLDivElement>(null);

  const reducedMotion = usePrefersReducedMotion();
  const parallaxEnabled = useParallaxEnabled(reducedMotion);
  const [isDesktopFrond, setIsDesktopFrond] = useState(true);

  useEffect(() => {
    const updateTier = () => {
      setIsDesktopFrond(window.innerWidth >= HONEST_FROND_SIZES.desktopMinWidth);
    };
    updateTier();
    window.addEventListener("resize", updateTier);
    return () => window.removeEventListener("resize", updateTier);
  }, []);

  useEffect(() => registerScrollTriggerRefresh(), []);

  // Glass cards animate outer wrappers only; chips start scale 0.85, opacity 0, y 24px; backdrop parallax 0.2x/0.5x
  useEffect(() => {
    if (reducedMotion) return;

    const section = sectionRef.current;
    if (!section) return;

    const ctx = gsap.context(() => {
      const cards = blockWrapRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
      const chips = chipRefs.current.filter((el): el is HTMLDivElement => Boolean(el));

      gsap.set(cards, { opacity: 0, y: 52, willChange: "transform, opacity" });
      gsap.set(chips, { opacity: 0, y: 24, scale: 0.85, willChange: "transform, opacity" });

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
        const cards = blockWrapRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
        const chips = chipRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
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
              stagger: 0.09,
              delay: handoffDelaySec + 0.14,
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

  const frondSize = isDesktopFrond ? HONEST_FROND_SIZES.desktop : HONEST_FROND_SIZES.mobile;
  const { honestByDesign } = messages;

  return (
    <section
      id="honest-by-design"
      ref={sectionRef}
      aria-labelledby="honest-by-design-heading"
      className="honest-section-backdrop scroll-mt-24 relative overflow-hidden py-20 sm:py-28"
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
            id="honest-by-design-heading"
            tabIndex={-1}
            className="text-3xl font-bold tracking-tight text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-brand)] sm:text-4xl"
          >
            {honestByDesign.heading}
          </h2>
          <p
            ref={introRef}
            data-section-intro
            className="mt-4 max-w-[65ch] text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg"
          >
            {honestByDesign.intro}
          </p>
        </div>

        {/* Three glass-thick pillar cards with blobs & fixed-size fronds strictly behind them */}
        <div className="relative mt-10">
          <div className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden="true">
            <div
              ref={blobPrimaryRef}
              className="honest-blob-primary absolute -left-8 top-0 h-64 w-64 rounded-full sm:h-80 sm:w-80"
            />
            <div
              ref={blobSecondaryRef}
              className="honest-blob-secondary absolute -right-8 bottom-0 h-64 w-64 rounded-full sm:h-80 sm:w-80"
            />

            <div ref={leftFrondWrapRef} className="absolute -left-10 top-8">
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
            {honestByDesign.blocks.map((block, index) => (
              <div
                key={block.id}
                ref={(el) => {
                  blockWrapRefs.current[index] = el;
                }}
                data-honest-card={block.id}
              >
                <article className="glass-thick flex h-full flex-col rounded-3xl p-5 sm:p-6">
                  <PillarPlaceholderIcon id={block.id} label={block.iconLabel} />
                  <h3 className="mt-4 text-xl font-bold leading-snug text-[var(--color-text)]">
                    {block.title}
                  </h3>
                  <p className="mt-2 text-base leading-relaxed text-[var(--color-text-muted)]">
                    {block.body}
                  </p>
                </article>
              </div>
            ))}
          </div>
        </div>

        {/* Confidence chips visual on plain token surfaces (no glass, no severity colors) */}
        <div className="relative z-10 mt-10">
          <h3 className="text-lg font-bold text-[var(--color-text)]">
            {honestByDesign.chipsHeading}
          </h3>
          <div
            data-testid="confidence-chips-group"
            className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3"
          >
            {honestByDesign.chips.map((chip, chipIndex) => {
              const cardBorderClass =
                chip.level === "high"
                  ? "border-2 border-[var(--color-brand)] bg-[var(--color-surface)]"
                  : chip.level === "medium"
                    ? "border-2 border-[var(--color-border-strong)] bg-[var(--color-surface)]"
                    : "border-2 border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)]";

              const pillClass =
                chip.level === "high"
                  ? "border border-[var(--color-brand)] bg-[var(--color-brand-subtle)] text-[var(--color-brand-text)]"
                  : chip.level === "medium"
                    ? "border border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] text-[var(--color-text)]"
                    : "border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]";

              return (
                <div
                  key={chip.level}
                  ref={(el) => {
                    chipRefs.current[chipIndex] = el;
                  }}
                  data-confidence-chip={chip.level}
                  className={`rounded-2xl p-4 sm:p-5 ${cardBorderClass}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-bold ${pillClass}`}
                    >
                      <ConfidenceLevelIcon level={chip.level} />
                      <span>{chip.label}</span>
                    </span>
                  </div>
                  <p className="mt-2.5 text-base leading-relaxed text-[var(--color-text-muted)]">
                    {chip.behavior}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Opaque closing boundary note */}
        <p
          data-testid="honest-closing-note"
          className="relative z-10 mt-8 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-5 py-4 text-base font-medium leading-relaxed text-[var(--color-text)]"
        >
          {honestByDesign.closingNote}
        </p>
      </div>
    </section>
  );
}
