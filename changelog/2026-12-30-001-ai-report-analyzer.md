# 2026-12-30-001 — AI report analyzer and homepage slider

**Agent/Author:** Claude Code
**Task:** bring the AI report analyzer of the client's other website to this one: own page, homepage slide, same limits and checks

## What changed
- New page `/ai-report-analyzer/` and `/ar/ai-report-analyzer/`: upload a snagging report (PDF), see defects by severity, ask up to 10 questions. Sections, FAQ, `WebApplication` and FAQ schema, sitemap entry.
- The homepage hero is now a two-slide slider. Slide 1 is the existing hero, unchanged. Slide 2 is the AI report box with an H2, so the page keeps one H1.
- Menu: "Sample report" is a dropdown with the AI report analyzer in it. Footer: link under Resources.
- Privacy policy (EN + AR): new section about uploaded reports.
- The 10-second pop-up does not open on the new page and waits while the report box is in use.
- Security updates that CI's `npm audit` asked for: `sanitize-html` 2.19, `domutils` 4.1, `semver` 7.8.6, and an `overrides` entry for `effect` (used inside Prisma 6, which pins an older version).

## Files touched
- New: `src/lib/ai-report/`, `src/app/api/ai-report/`, `src/components/ai-report/`, `src/components/home/HeroSlider.tsx`, `src/app/[locale]/ai-report-analyzer/page.tsx`, `docs/ai-report.md`, `tests/unit/ai-report-*.test.ts`
- Changed: `src/app/[locale]/page.tsx`, both dictionaries, `src/content/pages.{en,ar}.ts`, `src/content/types.ts`, `src/lib/{routes,schema,rate-limit}.ts`, `src/components/layout/{nav.ts,Footer.tsx,Header.tsx}`, `src/components/forms/LeadPopup.tsx`, `src/components/ui/Icon.tsx`, `.env.example`, `AGENTS.md`, `docs/`, `package.json`, `package-lock.json`

## Decisions & why
- **The AI provider is not named anywhere in this repository** (client rule, public repository). Address, key and model are server settings. A unit test checks the code and docs.
- Report text is kept in short-lived files, not MySQL or memory: a deploy does not end open chats, and nothing is kept longer than about an hour.
- `pdftotext` instead of an npm package: no new dependency, and it reads a 12 MB report in about a second.
- The daily limits use nginx's `X-Real-IP`, because a visitor can fake `X-Forwarded-For` and every AI request costs money.
- On phones slide 1 keeps its own height at the top and the slider buttons sit below it, so it looks the same as before.
- Menu items are 3px closer on each side below 1340px, to make room for the new dropdown arrow. This also stops the Arabic header from being cut off at 1280px.

## Follow-ups / known issues
- The server needs `poppler-utils`, two nginx lines and three `.env` values before the analyzer works: see `docs/ai-report.md`.
- The Arabic copy needs a check by a native speaker.
- Older bug, not changed here: in Arabic, sections with a sideways entrance stay 90px off (for example the quote card on `/ar/`). In `globals.css`, `[dir="rtl"] .section-reveal > *` is stronger than the `.is-in` rule that resets it.
- Remove the `effect` override once Prisma ships a fixed version itself.
