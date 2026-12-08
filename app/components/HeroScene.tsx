"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export interface HeroMediaSource {
  /** Optional WebP/JPEG frame URLs for Pattern A canvas scrubbing when real frames are ready */
  frames?: readonly string[];
  /** Optional All-Intra MP4 URL for Pattern C video scrubbing when real video is ready */
  videoSrc?: string;
}

/**
 * Single source of truth for the protected center safe zone and frond clearance.
 * Decorative edge fronds never cross into this centered lane or clip on its boundary.
 */
export const HERO_SAFE_ZONE = {
  /** Protected center lane width ratio on desktop/tablet (>= 640px): 40% centered => 30%..70% */
  desktopWidthRatio: 0.4,
  /** Protected center lane width ratio on mobile (< 640px): 70% centered => 15%..85% */
  mobileWidthRatio: 0.7,
  /** Margin (px) between a frond's inner edge and the safe-zone boundary */
  innerMarginPx: 24,
} as const;

/**
 * Fixed px frond sizes per breakpoint tier. Fronds never scale continuously with viewport width.
 * - desktop (>= 1024px): full size
 * - tablet (640..1023px): same size as desktop
 * - mobile (< 640px): 75% of desktop size, never smaller
 */
export const FROND_SIZE_CONFIG = {
  desktopMinWidth: 1024,
  tabletMinWidth: 640,
  scaleByTier: {
    desktop: 1,
    tablet: 1,
    mobile: 0.75,
  },
  base: {
    topFront: { width: 210, height: 92 },
    topBack: { width: 196, height: 92 },
    bottomFront: { width: 210, height: 96 },
    bottomBack: { width: 196, height: 96 },
    midFront: { width: 120, height: 260 },
    midBack: { width: 112, height: 260 },
    navUpper: { width: 148, height: 52 },
    navLower: { width: 190, height: 68 },
    cardTop: { width: 188, height: 84 },
    cardBottom: { width: 178, height: 80 },
  },
} as const;

export type FrondTier = "desktop" | "tablet" | "mobile";

export function getFrondTier(width: number): FrondTier {
  if (width >= FROND_SIZE_CONFIG.desktopMinWidth) return "desktop";
  if (width >= FROND_SIZE_CONFIG.tabletMinWidth) return "tablet";
  return "mobile";
}

interface HeroSceneProps {
  media?: HeroMediaSource;
  progress: number;
  reducedMotion: boolean;
  ariaLabel: string;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

interface FrondWidths {
  topFront: number;
  topBack: number;
  bottomFront: number;
  bottomBack: number;
  midFront: number;
  midBack: number;
  navUpper: number;
  navLower: number;
  cardTop: number;
  cardBottom: number;
}

function getConfiguredWidths(scale: number): FrondWidths {
  const b = FROND_SIZE_CONFIG.base;
  return {
    topFront: Math.round(b.topFront.width * scale),
    topBack: Math.round(b.topBack.width * scale),
    bottomFront: Math.round(b.bottomFront.width * scale),
    bottomBack: Math.round(b.bottomBack.width * scale),
    midFront: Math.round(b.midFront.width * scale),
    midBack: Math.round(b.midBack.width * scale),
    navUpper: Math.round(b.navUpper.width * scale),
    navLower: Math.round(b.navLower.width * scale),
    cardTop: Math.round(b.cardTop.width * scale),
    cardBottom: Math.round(b.cardBottom.width * scale),
  };
}

/**
 * Renders the hero visual stage.
 * - Accepts a frame sequence (canvas) or video later with the same 0..1 scroll progress contract.
 * - Uses a clearly marked PLACEHOLDER botanical scene (tokens + gradients only) until media exists.
 * - Three-zone placeholder layout: fixed-size edge fronds per breakpoint whose travel & position
 *   adapt dynamically from measured widths so inner tips stop 24px before the protected center lane.
 */
export function HeroScene({
  media,
  progress,
  reducedMotion,
  ariaLabel,
}: HeroSceneProps) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const framesRef = useRef<(HTMLImageElement | null)[]>([]);

  const topFrontRef = useRef<SVGSVGElement>(null);
  const topBackRef = useRef<SVGSVGElement>(null);
  const bottomFrontRef = useRef<SVGSVGElement>(null);
  const bottomBackRef = useRef<SVGSVGElement>(null);
  const midFrontRef = useRef<SVGSVGElement>(null);
  const midBackRef = useRef<SVGSVGElement>(null);
  const navUpperRef = useRef<SVGSVGElement>(null);
  const navLowerRef = useRef<SVGSVGElement>(null);
  const cardTopRef = useRef<SVGSVGElement>(null);
  const cardBottomRef = useRef<SVGSVGElement>(null);

  const [lowPower, setLowPower] = useState(false);
  const [sceneWidth, setSceneWidth] = useState(1280);
  const [measuredWidths, setMeasuredWidths] = useState<FrondWidths>(() =>
    getConfiguredWidths(1)
  );

  // Detect low-power / constrained devices to drop the secondary back frond layer
  useEffect(() => {
    const cores = navigator.hardwareConcurrency ?? 8;
    const navWithHints = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    const memory = navWithHints.deviceMemory ?? 8;
    const saveData = Boolean(navWithHints.connection?.saveData);
    if (cores <= 4 || memory <= 4 || saveData) {
      setLowPower(true);
    }
  }, []);

  // Measure container width on mount & debounced resize, refreshing ScrollTrigger afterwards
  useEffect(() => {
    const root = sceneRef.current;
    if (!root) return;

    const updateSceneWidth = () => {
      const rect = root.getBoundingClientRect();
      const width = rect.width > 0 ? rect.width : window.innerWidth;
      setSceneWidth(width);
    };

    updateSceneWidth();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const handleResize = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        updateSceneWidth();
        requestAnimationFrame(() => {
          ScrollTrigger.refresh();
        });
      }, 100);
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(root);
    window.addEventListener("resize", handleResize);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      ro.disconnect();
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  // Re-measure each frond SVG's own width AFTER React commits the active breakpoint's sizes
  const activeTier = getFrondTier(sceneWidth);
  useEffect(() => {
    const scale = FROND_SIZE_CONFIG.scaleByTier[activeTier];
    const fallback = getConfiguredWidths(scale);
    const readWidth = (el: SVGSVGElement | null, fb: number) => {
      if (!el) return fb;
      const w = el.width.baseVal.value;
      return w > 0 ? w : fb;
    };

    setMeasuredWidths({
      topFront: readWidth(topFrontRef.current, fallback.topFront),
      topBack: readWidth(topBackRef.current, fallback.topBack),
      bottomFront: readWidth(bottomFrontRef.current, fallback.bottomFront),
      bottomBack: readWidth(bottomBackRef.current, fallback.bottomBack),
      midFront: readWidth(midFrontRef.current, fallback.midFront),
      midBack: readWidth(midBackRef.current, fallback.midBack),
      navUpper: readWidth(navUpperRef.current, fallback.navUpper),
      navLower: readWidth(navLowerRef.current, fallback.navLower),
      cardTop: readWidth(cardTopRef.current, fallback.cardTop),
      cardBottom: readWidth(cardBottomRef.current, fallback.cardBottom),
    });
  }, [activeTier, sceneWidth, lowPower]);

  // Pattern A: Strided LOD Canvas Frame Loader when `media.frames` is provided
  useEffect(() => {
    const frameUrls = media?.frames;
    if (!frameUrls || frameUrls.length === 0) return;

    let cancelled = false;
    const total = frameUrls.length;
    framesRef.current = new Array(total).fill(null);

    const loadStride = (stride: number) =>
      new Promise<void>((resolve) => {
        const indices: number[] = [];
        for (let i = 0; i < total; i += stride) {
          if (!framesRef.current[i]) indices.push(i);
        }
        if (indices.length === 0) {
          resolve();
          return;
        }
        let done = 0;
        for (const idx of indices) {
          const url = frameUrls[idx];
          if (!url) {
            if (++done === indices.length) resolve();
            continue;
          }
          const img = new Image();
          img.decoding = "async";
          img.onload = () => {
            if (!cancelled) framesRef.current[idx] = img;
            if (++done === indices.length) resolve();
          };
          img.onerror = () => {
            if (++done === indices.length) resolve();
          };
          img.src = url;
        }
      });

    (async () => {
      for (const stride of [8, 4, 2, 1]) {
        if (cancelled) break;
        await loadStride(stride);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [media?.frames]);

  // Paint nearest loaded canvas frame for current progress
  useEffect(() => {
    const canvas = canvasRef.current;
    const frameUrls = media?.frames;
    if (!canvas || !frameUrls || frameUrls.length === 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    if (
      canvas.width !== Math.round(width * dpr) ||
      canvas.height !== Math.round(height * dpr)
    ) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    const targetIndex = Math.round(progress * (frameUrls.length - 1));
    let img: HTMLImageElement | null = framesRef.current[targetIndex] ?? null;
    if (!img) {
      for (let j = targetIndex - 1; j >= 0; j--) {
        if (framesRef.current[j]) {
          img = framesRef.current[j] ?? null;
          break;
        }
      }
    }
    if (!img) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const sw = img.naturalWidth * scale;
    const sh = img.naturalHeight * scale;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, (width - sw) / 2, (height - sh) / 2, sw, sh);
  }, [media?.frames, progress]);

  // Pattern C: Video fastSeek when `media.videoSrc` is provided
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !media?.videoSrc || !video.duration) return;
    const targetTime = progress * video.duration;
    if (Math.abs(video.currentTime - targetTime) > 0.015) {
      if ("fastSeek" in video && typeof video.fastSeek === "function") {
        video.fastSeek(targetTime);
      } else {
        video.currentTime = targetTime;
      }
    }
  }, [media?.videoSrc, progress]);

  const hasFrames = Boolean(media?.frames && media.frames.length > 0);
  const hasVideo = Boolean(!hasFrames && media?.videoSrc);

  // Center specimen motion (kept intact)
  const p = reducedMotion ? 0.35 : progress;
  const stemScale = 0.94 + p * 0.14;
  const rotateDeg = -6 + p * 12;
  const bloomOpacity = Math.min(1, 0.45 + p * 0.55);
  const reticleScale = 0.85 + p * 0.25;

  // Edge frond convergence: completes by 85% scroll and holds its framed position; static when reduced motion is active
  const frameT = reducedMotion ? 1 : smoothstep(clamp01(progress / 0.85));

  // Fixed size per breakpoint tier (never scales continuously with viewport width)
  const tier = getFrondTier(sceneWidth);
  const isMobileTier = tier === "mobile";
  const showBackLayer = !lowPower && !isMobileTier;
  const showMidLayer = sceneWidth >= 1280;
  const scale = FROND_SIZE_CONFIG.scaleByTier[tier];

  const sizeOf = (key: keyof typeof FROND_SIZE_CONFIG.base) => ({
    w: Math.round(FROND_SIZE_CONFIG.base[key].width * scale),
    h: Math.round(FROND_SIZE_CONFIG.base[key].height * scale),
  });

  const safeRatio = isMobileTier
    ? HERO_SAFE_ZONE.mobileWidthRatio
    : HERO_SAFE_ZONE.desktopWidthRatio;
  const safeLeft = (sceneWidth * (1 - safeRatio)) / 2;
  const availableSpace = Math.max(0, safeLeft - HERO_SAFE_ZONE.innerMarginPx);

  // Compute position & travel distance strictly from availableSpace and measured frond width:
  // If availableSpace < w, the outer edge crops off the viewport side while the inner edge stops at availableSpace.
  const computeRange = (w: number, staggerOutPx = 0, travelFactor = 1) => {
    const endX = availableSpace - staggerOutPx - w;
    const travel = Math.min(
      Math.max(16, availableSpace * 0.72),
      w * 0.95
    ) * travelFactor;
    const startX = Math.min(endX - travel, -w * 0.45);
    return lerp(startX, endX, frameT);
  };

  // On tight mobile, keep outer-crop travel proportional to availableSpace so tips still peek in at 0%
  const computeMobileRange = (w: number) => {
    const endX = availableSpace - w;
    const travel = Math.max(8, availableSpace * 0.65);
    const startX = endX - travel;
    return lerp(startX, endX, frameT);
  };

  const posX = isMobileTier
    ? {
        topFront: computeMobileRange(measuredWidths.topFront),
        topBack: computeMobileRange(measuredWidths.topBack),
        bottomFront: computeMobileRange(measuredWidths.bottomFront),
        bottomBack: computeMobileRange(measuredWidths.bottomBack),
        navUpper: computeMobileRange(measuredWidths.navUpper),
        navLower: computeMobileRange(measuredWidths.navLower),
        cardTop: computeMobileRange(measuredWidths.cardTop),
        cardBottom: computeMobileRange(measuredWidths.cardBottom),
        midFront: 0,
        midBack: 0,
      }
    : {
        topFront: computeRange(measuredWidths.topFront, 0, 1),
        topBack: computeRange(measuredWidths.topBack, 18, 0.62),
        bottomFront: computeRange(measuredWidths.bottomFront, 0, 1),
        bottomBack: computeRange(measuredWidths.bottomBack, 18, 0.62),
        navUpper: computeRange(measuredWidths.navUpper, 0, 0.7),
        navLower: computeRange(measuredWidths.navLower, 0, 0.75),
        cardTop: computeRange(measuredWidths.cardTop, 0, 0.68),
        cardBottom: computeRange(measuredWidths.cardBottom, 0, 0.72),
        midFront: (() => {
          const midStop = Math.min(availableSpace, Math.max(0, (sceneWidth - 1024) / 2));
          const endX = Math.min(0, midStop - measuredWidths.midFront);
          return lerp(endX - 48, endX, frameT);
        })(),
        midBack: (() => {
          const midStop = Math.min(availableSpace, Math.max(0, (sceneWidth - 1024) / 2));
          const endX = Math.min(-6, midStop - 12 - measuredWidths.midBack);
          return lerp(endX - 28, endX, frameT);
        })(),
      };

  const frontOpacity = isMobileTier ? 0.36 + frameT * 0.16 : 0.38 + frameT * 0.34;
  const backOpacity = 0.2 + frameT * 0.18;
  const refractOpacity = isMobileTier ? 0.36 + frameT * 0.14 : 0.42 + frameT * 0.12;

  const sTopFront = sizeOf("topFront");
  const sTopBack = sizeOf("topBack");
  const sBottomFront = sizeOf("bottomFront");
  const sBottomBack = sizeOf("bottomBack");
  const sMidFront = sizeOf("midFront");
  const sMidBack = sizeOf("midBack");
  const sNavUpper = sizeOf("navUpper");
  const sNavLower = sizeOf("navLower");
  const sCardTop = sizeOf("cardTop");
  const sCardBottom = sizeOf("cardBottom");

  const sceneVars: CSSProperties = {
    ["--hero-safe-desktop" as string]: `${HERO_SAFE_ZONE.desktopWidthRatio * 100}%`,
    ["--hero-safe-mobile" as string]: `${HERO_SAFE_ZONE.mobileWidthRatio * 100}%`,
  };

  return (
    <div
      ref={sceneRef}
      className="hero-backdrop relative h-full w-full overflow-hidden"
      role="img"
      aria-label={ariaLabel}
      style={sceneVars}
    >
      {hasFrames && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        />
      )}

      {hasVideo && (
        <video
          ref={videoRef}
          src={media?.videoSrc}
          muted
          playsInline
          preload="auto"
          className="absolute inset-0 h-full w-full object-cover"
          aria-hidden="true"
        />
      )}

      {/* PLACEHOLDER HERO SCENE: 3-zone botanical layout (fixed breakpoint frond sizes + protected center lane) */}
      {!hasFrames && !hasVideo && (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {/* Soft brand-green blobs behind nav pill, stage card, and center specimen */}
          <div
            className="hero-orb-primary absolute -top-20 left-[12%] h-[22rem] w-[22rem] rounded-full"
            style={{
              transform: `translate3d(${p * 42}px, ${p * 12}px, 0) scale(${0.96 + p * 0.12})`,
            }}
          />
          <div
            className="hero-orb-secondary absolute right-[6%] top-[4%] h-[22rem] w-[22rem] rounded-full"
            style={{
              transform: `translate3d(${p * -38}px, ${p * 18}px, 0)`,
            }}
          />
          <div
            className="hero-orb-accent absolute bottom-[12%] left-[14%] h-[21rem] w-[21rem] rounded-full"
            style={{
              transform: `translate3d(${p * 34}px, ${p * -20}px, 0) scale(${0.95 + p * 0.1})`,
            }}
          />

          {/* Protected Center Safe-Zone Marker (width set from HERO_SAFE_ZONE config) */}
          <div
            data-hero-safe-zone
            className="hero-safe-zone pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2"
          />

          {/* Under-nav lower refraction fronds (shown on all breakpoints, straddling nav bottom edge cleanly above h1) */}
          <svg
            ref={navLowerRef}
            width={sNavLower.w}
            height={sNavLower.h}
            viewBox="0 0 190 68"
            className="absolute left-0 top-[44px]"
            fill="none"
            style={{
              opacity: refractOpacity,
              transformOrigin: "center center",
              transform: `translate3d(${posX.navLower}px, 0, 0) rotate(${4 - frameT * 4}deg)`,
            }}
          >
            <path
              data-hero-frond-shape="left-nav-refract"
              d="M4 46 C58 18, 124 10, 184 26 C136 58, 66 64, 4 46 Z"
              className="hero-specimen-frond"
              strokeWidth="1.6"
            />
          </svg>
          <svg
            width={sNavLower.w}
            height={sNavLower.h}
            viewBox="0 0 190 68"
            className="absolute right-0 top-[44px]"
            fill="none"
            style={{
              opacity: refractOpacity,
              transformOrigin: "center center",
              transform: `translate3d(${-posX.navLower}px, 0, 0) scaleX(-1) rotate(${4 - frameT * 4}deg)`,
            }}
          >
            <path
              data-hero-frond-shape="right-nav-refract"
              d="M4 46 C58 18, 124 10, 184 26 C136 58, 66 64, 4 46 Z"
              className="hero-specimen-frond"
              strokeWidth="1.6"
            />
          </svg>

          {/* Under-card bottom refraction fronds (straddling stage card bottom-outer edge, below Search CTA on all breakpoints) */}
          <svg
            ref={cardBottomRef}
            width={sCardBottom.w}
            height={sCardBottom.h}
            viewBox="0 0 178 80"
            className="absolute left-0 top-[76%]"
            fill="none"
            style={{
              opacity: refractOpacity * 0.94,
              transformOrigin: "center center",
              transform: `translate3d(${posX.cardBottom}px, 0, 0) rotate(${-4 + frameT * 4}deg)`,
            }}
          >
            <path
              data-hero-frond-shape="left-card-bottom-refract"
              d="M4 22 C56 10, 118 24, 172 60 C116 74, 54 58, 4 22 Z"
              className="hero-specimen-frond"
              strokeWidth="1.7"
            />
          </svg>
          <svg
            width={sCardBottom.w}
            height={sCardBottom.h}
            viewBox="0 0 178 80"
            className="absolute right-0 top-[76%]"
            fill="none"
            style={{
              opacity: refractOpacity * 0.94,
              transformOrigin: "center center",
              transform: `translate3d(${-posX.cardBottom}px, 0, 0) scaleX(-1) rotate(${-4 + frameT * 4}deg)`,
            }}
          >
            <path
              data-hero-frond-shape="right-card-bottom-refract"
              d="M4 22 C56 10, 118 24, 172 60 C116 74, 54 58, 4 22 Z"
              className="hero-specimen-frond"
              strokeWidth="1.7"
            />
          </svg>

          {/* Bottom corner framing fronds (clear below stage card on all breakpoints) */}
          {showBackLayer && (
            <>
              <svg
                ref={bottomBackRef}
                width={sBottomBack.w}
                height={sBottomBack.h}
                viewBox="0 0 196 96"
                className="absolute bottom-[16px] left-0"
                fill="none"
                style={{
                  opacity: backOpacity,
                  transformOrigin: "center center",
                  transform: `translate3d(${posX.bottomBack}px, 0, 0) rotate(${4 - frameT * 4}deg)`,
                }}
              >
                <path
                  data-hero-frond-shape="left-bottom-back"
                  d="M4 80 C58 86, 122 72, 190 42 C128 20, 52 32, 4 80 Z"
                  className="hero-specimen-frond-back"
                  strokeWidth="1.5"
                />
              </svg>
              <svg
                width={sBottomBack.w}
                height={sBottomBack.h}
                viewBox="0 0 196 96"
                className="absolute bottom-[16px] right-0"
                fill="none"
                style={{
                  opacity: backOpacity,
                  transformOrigin: "center center",
                  transform: `translate3d(${-posX.bottomBack}px, 0, 0) scaleX(-1) rotate(${4 - frameT * 4}deg)`,
                }}
              >
                <path
                  data-hero-frond-shape="right-bottom-back"
                  d="M4 80 C58 86, 122 72, 190 42 C128 20, 52 32, 4 80 Z"
                  className="hero-specimen-frond-back"
                  strokeWidth="1.5"
                />
              </svg>
            </>
          )}
          <svg
            ref={bottomFrontRef}
            width={sBottomFront.w}
            height={sBottomFront.h}
            viewBox="0 0 210 96"
            className="absolute bottom-[16px] left-0"
            fill="none"
            style={{
              opacity: frontOpacity,
              transformOrigin: "center center",
              transform: `translate3d(${posX.bottomFront}px, 0, 0) rotate(${6 - frameT * 6}deg)`,
            }}
          >
            <path
              data-hero-frond-shape="left-bottom-front"
              d="M4 74 C70 86, 140 68, 204 32 C138 12, 58 26, 4 74 Z"
              className="hero-specimen-frond"
              strokeWidth="1.8"
            />
            <path
              d="M14 71 C80 70, 144 56, 194 34"
              className="hero-specimen-vein"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </svg>
          <svg
            width={sBottomFront.w}
            height={sBottomFront.h}
            viewBox="0 0 210 96"
            className="absolute bottom-[16px] right-0"
            fill="none"
            style={{
              opacity: frontOpacity,
              transformOrigin: "center center",
              transform: `translate3d(${-posX.bottomFront}px, 0, 0) scaleX(-1) rotate(${6 - frameT * 6}deg)`,
            }}
          >
            <path
              data-hero-frond-shape="right-bottom-front"
              d="M4 74 C70 86, 140 68, 204 32 C138 12, 58 26, 4 74 Z"
              className="hero-specimen-frond"
              strokeWidth="1.8"
            />
            <path
              d="M14 71 C80 70, 144 56, 194 34"
              className="hero-specimen-vein"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </svg>

          {/* Additional desktop & tablet frond layers (dropped on narrow mobile < 640px instead of shrinking) */}
          {!isMobileTier && (
            <>
              {/* Nav top-edge refraction fronds */}
              <svg
                ref={navUpperRef}
                width={sNavUpper.w}
                height={sNavUpper.h}
                viewBox="0 0 148 52"
                className="absolute left-0 top-[4px]"
                fill="none"
                style={{
                  opacity: refractOpacity,
                  transformOrigin: "center center",
                  transform: `translate3d(${posX.navUpper}px, 0, 0) rotate(${-4 + frameT * 4}deg)`,
                }}
              >
                <path
                  data-hero-frond-shape="left-nav-upper-refract"
                  d="M4 12 C48 6, 98 18, 142 44 C94 50, 44 40, 4 12 Z"
                  className="hero-specimen-frond"
                  strokeWidth="1.5"
                />
              </svg>
              <svg
                width={sNavUpper.w}
                height={sNavUpper.h}
                viewBox="0 0 148 52"
                className="absolute right-0 top-[4px]"
                fill="none"
                style={{
                  opacity: refractOpacity,
                  transformOrigin: "center center",
                  transform: `translate3d(${-posX.navUpper}px, 0, 0) scaleX(-1) rotate(${-4 + frameT * 4}deg)`,
                }}
              >
                <path
                  data-hero-frond-shape="right-nav-upper-refract"
                  d="M4 12 C48 6, 98 18, 142 44 C94 50, 44 40, 4 12 Z"
                  className="hero-specimen-frond"
                  strokeWidth="1.5"
                />
              </svg>

              {/* Top framing fronds (above headline) */}
              {showBackLayer && (
                <>
                  <svg
                    ref={topBackRef}
                    width={sTopBack.w}
                    height={sTopBack.h}
                    viewBox="0 0 196 92"
                    className="absolute left-0 top-[84px]"
                    fill="none"
                    style={{
                      opacity: backOpacity,
                      transformOrigin: "center center",
                      transform: `translate3d(${posX.topBack}px, 0, 0) rotate(${-4 + frameT * 4}deg)`,
                    }}
                  >
                    <path
                      data-hero-frond-shape="left-top-back"
                      d="M4 16 C58 10, 122 24, 190 54 C128 76, 52 64, 4 16 Z"
                      className="hero-specimen-frond-back"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M10 19 C72 26, 128 38, 182 53"
                      className="hero-specimen-vein-back"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                    />
                  </svg>
                  <svg
                    width={sTopBack.w}
                    height={sTopBack.h}
                    viewBox="0 0 196 92"
                    className="absolute right-0 top-[84px]"
                    fill="none"
                    style={{
                      opacity: backOpacity,
                      transformOrigin: "center center",
                      transform: `translate3d(${-posX.topBack}px, 0, 0) scaleX(-1) rotate(${-4 + frameT * 4}deg)`,
                    }}
                  >
                    <path
                      data-hero-frond-shape="right-top-back"
                      d="M4 16 C58 10, 122 24, 190 54 C128 76, 52 64, 4 16 Z"
                      className="hero-specimen-frond-back"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M10 19 C72 26, 128 38, 182 53"
                      className="hero-specimen-vein-back"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </>
              )}
              <svg
                ref={topFrontRef}
                width={sTopFront.w}
                height={sTopFront.h}
                viewBox="0 0 210 92"
                className="absolute left-0 top-[84px]"
                fill="none"
                style={{
                  opacity: frontOpacity,
                  transformOrigin: "center center",
                  transform: `translate3d(${posX.topFront}px, 0, 0) rotate(${-6 + frameT * 6}deg)`,
                }}
              >
                <path
                  data-hero-frond-shape="left-top-front"
                  d="M4 22 C70 10, 140 28, 204 64 C138 84, 58 70, 4 22 Z"
                  className="hero-specimen-frond"
                  strokeWidth="1.8"
                />
                <path
                  d="M14 25 C80 26, 144 40, 194 62"
                  className="hero-specimen-vein"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
              </svg>
              <svg
                width={sTopFront.w}
                height={sTopFront.h}
                viewBox="0 0 210 92"
                className="absolute right-0 top-[84px]"
                fill="none"
                style={{
                  opacity: frontOpacity,
                  transformOrigin: "center center",
                  transform: `translate3d(${-posX.topFront}px, 0, 0) scaleX(-1) rotate(${-6 + frameT * 6}deg)`,
                }}
              >
                <path
                  data-hero-frond-shape="right-top-front"
                  d="M4 22 C70 10, 140 28, 204 64 C138 84, 58 70, 4 22 Z"
                  className="hero-specimen-frond"
                  strokeWidth="1.8"
                />
                <path
                  d="M14 25 C80 26, 144 40, 194 62"
                  className="hero-specimen-vein"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
              </svg>

              {/* Stage card top-edge refraction fronds (strictly below buttons on >= 640px) */}
              <svg
                ref={cardTopRef}
                width={sCardTop.w}
                height={sCardTop.h}
                viewBox="0 0 188 84"
                className="absolute left-0 top-[62%]"
                fill="none"
                style={{
                  opacity: refractOpacity,
                  transformOrigin: "center center",
                  transform: `translate3d(${posX.cardTop}px, 0, 0) rotate(${5 - frameT * 5}deg)`,
                }}
              >
                <path
                  data-hero-frond-shape="left-card-refract"
                  d="M4 60 C58 24, 124 8, 182 20 C138 58, 68 76, 4 60 Z"
                  className="hero-specimen-frond"
                  strokeWidth="1.7"
                />
              </svg>
              <svg
                width={sCardTop.w}
                height={sCardTop.h}
                viewBox="0 0 188 84"
                className="absolute right-0 top-[62%]"
                fill="none"
                style={{
                  opacity: refractOpacity,
                  transformOrigin: "center center",
                  transform: `translate3d(${-posX.cardTop}px, 0, 0) scaleX(-1) rotate(${5 - frameT * 5}deg)`,
                }}
              >
                <path
                  data-hero-frond-shape="right-card-refract"
                  d="M4 60 C58 24, 124 8, 182 20 C138 58, 68 76, 4 60 Z"
                  className="hero-specimen-frond"
                  strokeWidth="1.7"
                />
              </svg>
            </>
          )}

          {/* Mid outer-margin fronds (>= 1280px only, clear of text column & center specimen) */}
          {showMidLayer && (
            <>
              {showBackLayer && (
                <>
                  <svg
                    ref={midBackRef}
                    width={sMidBack.w}
                    height={sMidBack.h}
                    viewBox="0 0 112 260"
                    className="absolute left-0 top-1/2 -translate-y-1/2"
                    fill="none"
                    style={{
                      opacity: backOpacity,
                      transformOrigin: "center center",
                      transform: `translate3d(${posX.midBack}px, 0, 0) rotate(${-3 + frameT * 3}deg)`,
                    }}
                  >
                    <path
                      data-hero-frond-shape="left-mid-back"
                      d="M4 44 C52 54, 90 88, 108 134 C62 128, 22 98, 4 44 Z"
                      className="hero-specimen-frond-back"
                      strokeWidth="1.5"
                    />
                  </svg>
                  <svg
                    width={sMidBack.w}
                    height={sMidBack.h}
                    viewBox="0 0 112 260"
                    className="absolute right-0 top-1/2 -translate-y-1/2"
                    fill="none"
                    style={{
                      opacity: backOpacity,
                      transformOrigin: "center center",
                      transform: `translate3d(${-posX.midBack}px, 0, 0) scaleX(-1) rotate(${-3 + frameT * 3}deg)`,
                    }}
                  >
                    <path
                      data-hero-frond-shape="right-mid-back"
                      d="M4 44 C52 54, 90 88, 108 134 C62 128, 22 98, 4 44 Z"
                      className="hero-specimen-frond-back"
                      strokeWidth="1.5"
                    />
                  </svg>
                </>
              )}
              <svg
                ref={midFrontRef}
                width={sMidFront.w}
                height={sMidFront.h}
                viewBox="0 0 120 260"
                className="absolute left-0 top-1/2 -translate-y-1/2"
                fill="none"
                style={{
                  opacity: frontOpacity,
                  transformOrigin: "center center",
                  transform: `translate3d(${posX.midFront}px, 0, 0) rotate(${-5 + frameT * 5}deg)`,
                }}
              >
                <path
                  data-hero-frond-shape="left-mid-front"
                  d="M6 122 C58 118, 98 150, 114 200 C68 196, 26 168, 6 122 Z"
                  className="hero-specimen-frond"
                  strokeWidth="1.8"
                />
                <path
                  d="M12 128 C54 140, 88 166, 108 194"
                  className="hero-specimen-vein"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
              </svg>
              <svg
                width={sMidFront.w}
                height={sMidFront.h}
                viewBox="0 0 120 260"
                className="absolute right-0 top-1/2 -translate-y-1/2"
                fill="none"
                style={{
                  opacity: frontOpacity,
                  transformOrigin: "center center",
                  transform: `translate3d(${-posX.midFront}px, 0, 0) scaleX(-1) rotate(${-5 + frameT * 5}deg)`,
                }}
              >
                <path
                  data-hero-frond-shape="right-mid-front"
                  d="M6 122 C58 118, 98 150, 114 200 C68 196, 26 168, 6 122 Z"
                  className="hero-specimen-frond"
                  strokeWidth="1.8"
                />
                <path
                  d="M12 128 C54 140, 88 166, 108 194"
                  className="hero-specimen-vein"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
              </svg>
            </>
          )}

          {/* Center specimen and its scroll motion (preserved intact) */}
          <div
            className="absolute inset-0 flex items-center justify-center lg:justify-end lg:pr-[10%]"
            style={{
              transform: `scale(${stemScale}) rotate(${rotateDeg}deg)`,
              opacity: bloomOpacity,
            }}
          >
            <svg
              viewBox="0 0 420 460"
              className="h-[72%] max-h-[440px] w-auto opacity-85"
              fill="none"
            >
              {/* Specimen inspection ring */}
              <g
                style={{
                  transformOrigin: "210px 210px",
                  transform: `scale(${reticleScale})`,
                }}
              >
                <circle
                  cx="210"
                  cy="210"
                  r="148"
                  className="hero-specimen-stroke"
                  strokeWidth="1.25"
                  strokeDasharray="6 8"
                  opacity="0.45"
                />
                <circle
                  cx="210"
                  cy="210"
                  r="102"
                  className="hero-specimen-stroke"
                  strokeWidth="1"
                  opacity="0.3"
                />
              </g>

              {/* Central botanical stem */}
              <path
                d="M210 420 C210 340, 206 250, 210 110"
                className="hero-specimen-stroke"
                strokeWidth="3"
                strokeLinecap="round"
              />

              {/* Lower left leaf */}
              <path
                d="M208 320 C145 318, 92 276, 84 222 C136 226, 186 258, 208 320 Z"
                className="hero-specimen-fill hero-specimen-stroke"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M204 316 C164 290, 128 262, 92 228"
                className="hero-specimen-vein"
                strokeWidth="1.4"
                strokeLinecap="round"
              />

              {/* Lower right leaf */}
              <path
                d="M212 285 C275 282, 330 240, 340 184 C286 188, 234 220, 212 285 Z"
                className="hero-specimen-fill hero-specimen-stroke"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M216 280 C256 254, 294 226, 332 190"
                className="hero-specimen-vein"
                strokeWidth="1.4"
                strokeLinecap="round"
              />

              {/* Upper left leaf */}
              <path
                d="M209 205 C160 198, 122 160, 118 112 C164 120, 198 154, 209 205 Z"
                className="hero-specimen-fill hero-specimen-stroke"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M206 200 C176 175, 148 150, 124 120"
                className="hero-specimen-vein"
                strokeWidth="1.4"
                strokeLinecap="round"
              />

              {/* Upper crown bud / flower */}
              <path
                d="M210 112 C188 92, 186 58, 210 38 C234 58, 232 92, 210 112 Z"
                className="hero-specimen-fill hero-specimen-stroke"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M210 120 C244 114, 272 90, 278 60 C248 64, 222 86, 210 120 Z"
                className="hero-specimen-fill hero-specimen-stroke"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      )}
    </div>
  );
}
