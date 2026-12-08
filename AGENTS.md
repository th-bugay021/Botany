On this machine, run Python as `py`, not `python`.

# Project rules: Plant Identifier

Product: global plant identification website. Source of truth: docs/PRD.md.

## Safety rules (never violate)
- Toxicity is shown first. Severities: Toxic, Caution, Generally low risk, Unknown.
- Unknown never looks like safe. Severity is never color alone (icon + text label + edge style).
- Never say a plant is safe to eat from a photo.
- Never show a plant fact without a database record and a source. Missing data = "Not available."
- Below the low-confidence cutoff, do not name an answer. Ask for another photo.
- Never invent plant, toxicity or emergency-contact data. Placeholder data must be marked UNVERIFIED in seeds and in the UI.

## Design rules
- For ANY UI work, use the plant-id-design-system skill before writing code.
- Colors come only from tokens.css variables. No raw hex/rgb/hsl and no default Tailwind palette classes.
- Glass classes (glass, glass-thin, glass-thick) only on nav, cards, sheets, chips and secondary buttons. Never on severity banners, the emergency block, or the disclaimer.
- Use the SeverityBanner component for all toxicity UI. Do not write a new one.
- Run `py scripts/check_ui.py <src-dir>` from the skill before calling UI work done, and show the real output.

## Engineering rules
- Next.js App Router, TypeScript strict mode, Tailwind.
- Secrets only in server code and env vars. Never commit real keys. Maintain .env.example.
- All user-facing text goes through the i18n layer. No hardcoded UI strings.
- Identification providers sit behind one interface. UI never imports a provider directly.
- Motion and animation only on marketing pages. Respect prefers-reduced-motion.
- Accessibility target: WCAG 2.2 AA.

## Workflow rules
- Work in small steps. After each step, summarize what changed and which files.
- Run lint, typecheck and tests before saying a step is done. Report real output, not assumptions.
- Ask before adding dependencies outside the standard stack or running destructive commands.
- If a requirement is unclear or conflicts with the PRD, stop and ask. Don't guess.
