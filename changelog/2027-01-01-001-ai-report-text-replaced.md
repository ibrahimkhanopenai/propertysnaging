# 2027-01-01-001 — New text for the AI report analyzer

**Agent/Author:** Claude Code
**Task:** swap the visible text of the AI report analyzer with the client's other website; change nothing else

## What changed
- New text (EN + AR) on `/ai-report-analyzer/` and the homepage AI slide: heading, intro, buttons, upload box, summary titles, chat greeting, page sections and FAQ.
- "How it works" (4 numbered steps) became "Your Snagging Report, Made Easy to Understand" (5 points with icons).
- The upload box has one extra line under its title.

## Files touched
- `src/i18n/dictionaries/{en,ar}.ts` (`aiReport` only: `howItWorks` → `tryIt`, `page.steps` → `page.features`, new `box.text`)
- `src/app/[locale]/ai-report-analyzer/page.tsx`, `src/components/ai-report/{AiReportHero,ReportAnalyzer}.tsx`, `docs/ai-report.md`

## Decisions & why
- Page title, meta description, menu name, error messages and the WhatsApp message are unchanged.
- Two FAQs stay from the old text: what happens to an uploaded report (required by `docs/ai-report.md`) and asking in Arabic (only this site can do that).
- Hyphenated words in the heading don't break, so "AI-Powered" stays on one line.

## Follow-ups / known issues
- Publish together with the other website, so the same text is not on both.
- The new Arabic text needs a check by a native speaker.
- The client should be able to support the "World's First" claim.
