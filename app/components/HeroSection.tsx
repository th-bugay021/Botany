"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import type { SiteMessages } from "../i18n/messages";
import { HeroScene, type HeroMediaSource } from "./HeroScene";

gsap.registerPlugin(ScrollTrigger);

interface HeroSectionProps {
  messages: SiteMessages;
  media?: HeroMediaSource;
}

export function HeroSection({ messages, media }: HeroSectionProps) {
  const trackRef = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Respect prefers-reduced-motion dynamically
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Initialize Lenis + GSAP ScrollTrigger only when reduced motion is off
  useEffect(() => {
    if (reducedMotion) {
      setProgress(0);
      return;
    }

    const trackEl = trackRef.current;
    if (!trackEl) return;

    const lenis = new Lenis({
      lerp: 0.12,
      smoothWheel: true,
      wheelMultiplier: 0.9,
      syncTouch: false,
      touchMultiplier: 1,
    });

    lenis.on("scroll", ScrollTrigger.update);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const trigger = ScrollTrigger.create({
      trigger: trackEl,
      start: "top top",
      end: "bottom bottom",
      scrub: true,
      onUpdate: (self) => {
        setProgress(self.progress);
      },
    });

    return () => {
      trigger.kill();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, [reducedMotion]);

  const stages = messages.hero.stages;
  const stageIndex = Math.min(
    stages.length - 1,
    Math.floor(progress * stages.length)
  );
  const activeStage = stages[stageIndex] ?? stages[0];

  return (
    <section
      id="top"
      ref={trackRef}
      aria-label={messages.a11y.heroRegion}
      className={
        reducedMotion
          ? "relative min-h-[100svh]"
          : "relative min-h-[185svh]"
      }
    >
      <div
        className={
          reducedMotion
            ? "relative flex min-h-[100svh] w-full items-center overflow-hidden pt-24 pb-12"
            : "sticky top-0 flex min-h-[100svh] w-full items-center overflow-hidden pt-24 pb-12"
        }
      >
        {/* Full-bleed background stage (placeholder gradient + botanical specimen, or future frames/video) */}
        <div className="absolute inset-0">
          <HeroScene
            media={media}
            progress={progress}
            reducedMotion={reducedMotion}
            ariaLabel={messages.a11y.heroScenePlaceholder}
          />
        </div>

        {/* Foreground content */}
        <div className="relative z-10 mx-auto w-full max-w-5xl px-4 sm:px-6">
          <div className="max-w-xl">
            <h1 className="text-3xl font-bold leading-tight tracking-tight text-text sm:text-5xl">
              {messages.hero.headline}
            </h1>

            <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-text sm:text-lg">
              {messages.hero.subhead}
            </p>

            {/* Primary opaque CTA + Secondary glass CTA */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                id="identify"
                href="#how-it-works"
                className="btn-primary text-base"
              >
                {messages.hero.primaryCta}
              </a>

              <a
                id="search"
                href="#safety-levels"
                className="glass-clear glass-press btn-secondary-glass text-base"
              >
                {messages.hero.secondaryCta}
              </a>
            </div>

            {/* Stage indicator card (regular .glass; uses primary text contrast over hero backdrop) */}
            <div className="glass mt-8 max-w-md px-4 py-3.5">
              <p className="text-sm font-medium text-text-muted">
                {reducedMotion
                  ? messages.hero.reducedMotionNote
                  : messages.hero.scrollHint}
              </p>
              {activeStage && (
                <p className="mt-1 text-base font-medium text-text">
                  {activeStage.caption}
                </p>
              )}
              <p className="mt-2 text-sm text-text-muted">
                {messages.hero.placeholderBadge}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
