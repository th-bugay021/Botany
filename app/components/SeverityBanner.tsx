import { useId, type ReactNode } from "react";
import "../styles/severity-banner.css";

export type Severity = "toxic" | "caution" | "low" | "unknown";

/** Strings are English defaults. In the app, pass `copy` from the i18n layer (never hardcode in components). */
export type SeverityCopy = { label: string; detail: string };
export const DEFAULT_COPY: Record<Severity, SeverityCopy> = {
  toxic: { label: "Toxic", detail: "Do not touch or eat. Keep children and pets away." },
  caution: { label: "Use caution", detail: "Can cause harm in some situations. Keep children and pets away." },
  low: { label: "Generally low risk", detail: "Do not eat or use it based on this result." },
  unknown: { label: "Unknown risk", detail: "No reliable safety data. Treat as potentially harmful." },
};

/** Four distinct silhouettes: octagon, triangle, circle, dashed circle. No checkmarks: a check reads as "approved". */
function Icon({ severity }: { severity: Severity }) {
  const common = { className: "sev-banner__icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const, "aria-hidden": true };
  switch (severity) {
    case "toxic":
      return (<svg {...common}><path d="M8.2 2.8h7.6l5.4 5.4v7.6l-5.4 5.4H8.2l-5.4-5.4V8.2z" /><path d="M12 7.5v6M12 16.6v.01" /></svg>);
    case "caution":
      return (<svg {...common}><path d="M12 3 2.5 20h19L12 3Z" /><path d="M12 10v4.5M12 17.5v.01" /></svg>);
    case "low":
      return (<svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.8v.01" /></svg>);
    case "unknown":
      return (<svg {...common}><circle cx="12" cy="12" r="9" strokeDasharray="3 3" /><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.2 1-1.2 1.9M12 16.8v.01" /></svg>);
  }
}

type Props = {
  severity: Severity;
  /** Audiences affected at this level, already translated, e.g. ["People", "Dogs", "Cats"]. */
  audiences?: string[];
  /** Override the default copy (from i18n). */
  copy?: Partial<SeverityCopy>;
  /** Optional extra content, e.g. a symptoms summary. Keep it short. */
  children?: ReactNode;
};

/** Opaque on purpose. Never wrap in or combine with glass classes. Render it FIRST on the result page. */
export function SeverityBanner({ severity, audiences, copy, children }: Props) {
  const uid = useId();
  const text = { ...DEFAULT_COPY[severity], ...copy };
  const id = `sev-${severity}-label-${uid.replace(/:/g, "")}`;
  return (
    <section className="sev-banner" data-severity={severity} aria-labelledby={id}>
      <Icon severity={severity} />
      <div>
        <strong id={id} className="sev-banner__label">{text.label}</strong>
        <span className="sev-banner__detail">{text.detail}</span>
        {audiences && audiences.length > 0 && (
          <ul className="sev-banner__audiences" aria-label="Affects">
            {audiences.map((a) => (<li key={a}>{a}</li>))}
          </ul>
        )}
        {children}
      </div>
    </section>
  );
}
