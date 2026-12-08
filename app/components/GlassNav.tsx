"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SiteMessages } from "../i18n/messages";

type ThemeMode = "light" | "dark";
type NavSectionId = "how-it-works" | "safety-levels" | "sample-result" | "global";

interface GlassNavProps {
  messages: SiteMessages;
}

function SunIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
    </svg>
  );
}

export function GlassNav({ messages }: GlassNavProps) {
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSectionId | null>(null);

  const headerInnerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const firstSheetLinkRef = useRef<HTMLAnchorElement>(null);
  const openScrollYRef = useRef(0);

  const navItems: readonly { id: NavSectionId; href: string; label: string }[] = [
    { id: "how-it-works", href: "#how-it-works", label: messages.nav.howItWorks },
    { id: "safety-levels", href: "#safety-levels", label: messages.nav.safetyLevels },
    { id: "sample-result", href: "#sample-result", label: messages.nav.sampleResult },
    { id: "global", href: "#global", label: messages.nav.global },
  ];

  useEffect(() => {
    const root = document.documentElement;
    const explicit = root.getAttribute("data-theme");
    if (explicit === "light" || explicit === "dark") {
      setTheme(explicit);
      return;
    }
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    setTheme(prefersDark ? "dark" : "light");
  }, []);

  const toggleTheme = () => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    setTheme(next);
  };

  const closeMenu = useCallback((options?: { returnFocus?: boolean }) => {
    setMenuOpen(false);
    if (options?.returnFocus) {
      requestAnimationFrame(() => {
        menuButtonRef.current?.focus({ preventScroll: true });
      });
    }
  }, []);

  const toggleMenu = () => {
    if (menuOpen) {
      closeMenu({ returnFocus: true });
    } else {
      openScrollYRef.current = window.scrollY;
      setMenuOpen(true);
    }
  };

  // Focus first sheet item on open, trap focus inside sheet, and close on Escape/outside/scroll
  useEffect(() => {
    if (!menuOpen) return;

    const focusTimer = requestAnimationFrame(() => {
      firstSheetLinkRef.current?.focus({ preventScroll: true });
    });

    const getSheetFocusables = (): HTMLElement[] => {
      const sheet = sheetRef.current;
      if (!sheet) return [];
      return Array.from(
        sheet.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu({ returnFocus: true });
        return;
      }

      if (event.key === "Tab") {
        const focusables = getSheetFocusables();
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        const insideSheet = Boolean(sheetRef.current && active && sheetRef.current.contains(active));

        if (event.shiftKey) {
          if (!insideSheet || active === first) {
            event.preventDefault();
            last?.focus();
          }
        } else {
          if (!insideSheet || active === last) {
            event.preventDefault();
            first?.focus();
          }
        }
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (headerInnerRef.current && target && !headerInnerRef.current.contains(target)) {
        closeMenu({ returnFocus: true });
      }
    };

    const onWheelOrTouchMove = () => {
      closeMenu({ returnFocus: true });
    };

    const onWindowScroll = () => {
      if (Math.abs(window.scrollY - openScrollYRef.current) > 4) {
        closeMenu({ returnFocus: true });
      }
    };

    const mqDesktop = window.matchMedia("(min-width: 768px)");
    const onBreakpointChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        closeMenu({ returnFocus: false });
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("wheel", onWheelOrTouchMove, { passive: true });
    window.addEventListener("touchmove", onWheelOrTouchMove, { passive: true });
    window.addEventListener("scroll", onWindowScroll, { passive: true });
    mqDesktop.addEventListener("change", onBreakpointChange);

    return () => {
      cancelAnimationFrame(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("wheel", onWheelOrTouchMove);
      window.removeEventListener("touchmove", onWheelOrTouchMove);
      window.removeEventListener("scroll", onWindowScroll);
      mqDesktop.removeEventListener("change", onBreakpointChange);
    };
  }, [menuOpen, closeMenu]);

  // IntersectionObserver scrollspy: highlights active section, clears in hero
  useEffect(() => {
    const observedIds = ["top", "how-it-works", "safety-levels", "sample-result", "global"] as const;
    const navIds = new Set<NavSectionId>(["how-it-works", "safety-levels", "sample-result", "global"]);
    const elements = observedIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const entryMap = new Map<string, IntersectionObserverEntry>();

    const updateActiveFromEntries = () => {
      const vh = window.innerHeight || 800;
      const bandTop = 96;
      const bandBottom = vh * 0.55;

      const topEntry = entryMap.get("top");
      const heroEl = document.getElementById("top");
      const heroRect = topEntry?.boundingClientRect ?? heroEl?.getBoundingClientRect();

      const intersectingNav: { id: NavSectionId; overlap: number; top: number }[] = [];
      for (const id of navIds) {
        const entry = entryMap.get(id);
        if (!entry?.isIntersecting) continue;
        const r = entry.boundingClientRect;
        const overlap = Math.max(0, Math.min(r.bottom, bandBottom) - Math.max(r.top, bandTop));
        intersectingNav.push({ id, overlap, top: r.top });
      }

      if (heroRect && heroRect.bottom > vh * 0.4) {
        setActiveSection(null);
        return;
      }

      if (intersectingNav.length > 0) {
        intersectingNav.sort(
          (a, b) => b.overlap - a.overlap || Math.abs(a.top - bandTop) - Math.abs(b.top - bandTop)
        );
        setActiveSection(intersectingNav[0]!.id);
        return;
      }

      if (heroRect && heroRect.bottom > bandTop + 120) {
        setActiveSection(null);
        return;
      }

      let fallback: NavSectionId | null = null;
      for (const id of ["how-it-works", "safety-levels", "sample-result", "global"] as const) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= bandBottom) {
          fallback = id;
        }
      }
      setActiveSection(fallback);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          entryMap.set(entry.target.id, entry);
        }
        updateActiveFromEntries();
      },
      {
        rootMargin: "-96px 0px -45% 0px",
        threshold: [0, 0.1, 0.25, 0.5],
      }
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, []);

  const themeAriaLabel =
    theme === "dark"
      ? messages.a11y.toggleThemeToLight
      : messages.a11y.toggleThemeToDark;

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-4 sm:pt-4 lg:px-6 pointer-events-none">
      <div ref={headerInnerRef} className="mx-auto max-w-5xl">
        <nav
          aria-label={messages.a11y.primaryNav}
          className={
            menuOpen
              ? "pointer-events-auto flex w-full items-center justify-between gap-2 rounded-full border border-border-strong bg-surface px-3 py-1.5 lg:px-4"
              : "glass-clear pointer-events-auto flex w-full items-center justify-between gap-2 rounded-full px-3 py-1.5 lg:px-4"
          }
        >
          {/* Text wordmark — replace with logo asset from public/brand/ once ready */}
          <a
            href="#top"
            onClick={() => {
              if (menuOpen) closeMenu({ returnFocus: false });
            }}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center gap-2 rounded-full px-2 text-base font-bold tracking-tight text-text no-underline"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5 shrink-0 text-brand-text"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 21V9" />
              <path d="M12 13c4.5 0 7-3.2 7-8-4.5 0-7 2.8-7 8Z" />
              <path d="M12 16c-4 0-6.5-2.6-6.5-6.5 4 0 6.5 2.4 6.5 6.5Z" />
            </svg>
            <span>{messages.nav.wordmark}</span>
          </a>

          <div className="hidden items-center md:flex md:gap-0.5 lg:gap-1">
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  aria-current={isActive ? "location" : undefined}
                  className={`inline-flex min-h-[44px] items-center whitespace-nowrap rounded-full md:px-2 lg:px-3 text-base text-text no-underline transition-colors hover:bg-brand-subtle ${
                    isActive
                      ? "font-bold underline decoration-2 underline-offset-[6px] decoration-[var(--color-brand-text)]"
                      : "font-medium"
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={themeAriaLabel}
              className="hidden md:inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-border-strong bg-surface text-text transition-colors hover:bg-brand-subtle cursor-pointer"
            >
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
            </button>

            <a
              href="#how-it-works"
              onClick={() => {
                if (menuOpen) closeMenu({ returnFocus: false });
              }}
              className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-full bg-brand px-3 text-sm font-semibold text-on-brand no-underline transition-colors hover:bg-brand-hover lg:px-4 lg:text-base"
            >
              {messages.nav.identifyCta}
            </a>

            <button
              ref={menuButtonRef}
              type="button"
              onClick={toggleMenu}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-sheet"
              aria-label={menuOpen ? messages.nav.closeMenu : messages.nav.openMenu}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-border-strong bg-surface text-text transition-colors hover:bg-brand-subtle cursor-pointer md:hidden"
            >
              {menuOpen ? (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              ) : (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M4 7h16" />
                  <path d="M4 12h16" />
                  <path d="M4 17h16" />
                </svg>
              )}
            </button>
          </div>
        </nav>

        {menuOpen && (
          <div
            ref={sheetRef}
            id="mobile-nav-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={messages.a11y.mobileNavSheet}
            className="glass-thick pointer-events-auto mt-2 w-full rounded-3xl p-2 md:hidden"
          >
            <ul className="m-0 list-none space-y-1 p-0">
              {navItems.map((item, idx) => {
                const isActive = activeSection === item.id;
                return (
                  <li key={item.id}>
                    <a
                      ref={idx === 0 ? firstSheetLinkRef : undefined}
                      href={item.href}
                      aria-current={isActive ? "location" : undefined}
                      onClick={() => closeMenu({ returnFocus: false })}
                      className={`flex min-h-[44px] w-full items-center justify-between rounded-2xl px-4 py-2.5 text-base text-text no-underline transition-colors hover:bg-brand-subtle ${
                        isActive
                          ? "font-bold underline decoration-2 underline-offset-[6px] decoration-[var(--color-brand-text)]"
                          : "font-medium"
                      }`}
                    >
                      <span>{item.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>

            <div className="mt-1.5 border-t border-border pt-1.5">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={themeAriaLabel}
                className="flex min-h-[44px] w-full items-center justify-between rounded-2xl px-4 py-2.5 text-base font-medium text-text transition-colors hover:bg-brand-subtle cursor-pointer"
              >
                <span>{themeAriaLabel}</span>
                {theme === "dark" ? <SunIcon /> : <MoonIcon />}
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
