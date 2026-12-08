import type { SiteMessages } from "../i18n/messages";

interface SiteFooterProps {
  messages: SiteMessages;
}

export function SiteFooter({ messages }: SiteFooterProps) {
  const { footer } = messages;
  const currentYear = String(new Date().getFullYear());
  const copyrightText = footer.copyrightTemplate
    .replace("{year}", currentYear)
    .replace("{brand}", footer.wordmark);

  const productLinks = [
    { href: "#how-it-works", label: footer.links.howItWorks },
    { href: "#safety-levels", label: footer.links.safetyLevels },
    { href: "#sample-result", label: footer.links.sampleResult },
    { href: "#honest-by-design", label: footer.links.honestByDesign },
    { href: "#global", label: footer.links.global },
  ];

  return (
    <footer
      id="site-footer"
      className="border-t border-[var(--color-border-strong)] bg-[var(--color-surface)] pt-14 pb-[calc(3.5rem+env(safe-area-inset-bottom,0px))]"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-12">
          {/* Brand wordmark + standing opaque disclaimer */}
          <div className="space-y-4">
            {/* Logo asset slot kept in public/brand/ until supplied */}
            <div className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[var(--color-text)]">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5 shrink-0 text-[var(--color-brand-text)]"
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
              <span>{footer.wordmark}</span>
            </div>

            <p className="max-w-[55ch] text-base leading-relaxed text-[var(--color-text-muted)]">
              {footer.startingPointLine}
            </p>

            {/* Standing disclaimer: opaque token surface, never glass, always visible */}
            <div
              data-testid="footer-disclaimer"
              className="max-w-xl rounded-2xl border-2 border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] p-4 sm:p-5"
            >
              <p className="text-sm font-bold text-[var(--color-text)]">
                {footer.disclaimerHeading}
              </p>
              <p className="mt-1 text-base font-medium leading-relaxed text-[var(--color-text)]">
                {footer.disclaimerText}
              </p>
            </div>
          </div>

          {/* Product and placeholder Legal link groups */}
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
            <nav aria-label={footer.productHeading}>
              <h2 className="text-base font-bold text-[var(--color-text)]">
                {footer.productHeading}
              </h2>
              <ul className="mt-3 list-none space-y-1 p-0">
                {productLinks.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      className="inline-flex min-h-[44px] items-center rounded-lg px-2 text-base font-medium text-[var(--color-text)] no-underline hover:bg-[var(--color-brand-subtle)] hover:text-[var(--color-brand-text)]"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div>
              <h2 className="text-base font-bold text-[var(--color-text)]">
                {footer.legalHeading}
              </h2>
              <ul className="mt-3 list-none space-y-1 p-0">
                {footer.legalPlaceholders.map((item) => (
                  <li key={item.id}>
                    <span
                      aria-disabled="true"
                      aria-label={item.ariaLabel}
                      className="inline-flex min-h-[44px] items-center gap-2.5 px-2 text-base font-medium text-[var(--color-text-muted)]"
                    >
                      <span>{item.label}</span>
                      <span className="rounded-full border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] px-2.5 py-0.5 text-xs font-bold text-[var(--color-text)]">
                        {item.status}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom bar: dynamic copyright + Back to top link */}
        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-[var(--color-border)] pt-6 sm:flex-row sm:items-center">
          <p data-testid="footer-copyright" className="text-base text-[var(--color-text-muted)]">
            {copyrightText}
          </p>

          <a
            href="#top"
            data-testid="back-to-top"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] px-4 py-2 text-base font-semibold text-[var(--color-text)] no-underline hover:bg-[var(--color-brand-subtle)] hover:text-[var(--color-brand-text)]"
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 19V5" />
              <path d="M5 12l7-7 7 7" />
            </svg>
            <span>{footer.backToTop}</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
