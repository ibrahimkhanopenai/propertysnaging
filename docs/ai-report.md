# AI report analyzer

Visitors upload a snagging report (PDF). AI sorts the defects into critical, moderate and minor, then answers questions about that report. On the homepage (hero slide 2) and at `/ai-report-analyzer/`, in English and Arabic.

> **Never name the AI provider or model** in this repository or on the site (client rule; the repository is public). They live only in the server's `.env`. Visitors are told that an external AI service processes the text: keep that note, the FAQ and the privacy policy section.

## Files
| What | Where |
|---|---|
| Heading + box (both pages) | `components/ai-report/AiReportHero.tsx` |
| Upload form, summary, chat | `components/ai-report/ReportAnalyzer.tsx`, `ReportSummary.tsx`, `savedChat.ts` |
| Homepage slider | `components/home/HeroSlider.tsx` |
| API | `app/api/ai-report/analyze/`, `app/api/ai-report/question/` |
| PDF text, prompts, parsing, storage, AI request | `lib/ai-report/` |
| Copy, errors, FAQ | `aiReport` in both dictionaries |

## Flow
1. The PDF goes to `analyze/`. `pdftotext` reads it through a pipe, so the file is never written to disk.
2. Emails and UAE phone numbers are removed. Files without readable text, over 300,000 characters or clearly not a snagging report are refused before any AI request.
3. The whole text is sent once. The answer is parsed into sections; the headings stay English in the prompt, the page shows its own titles.
4. A question sends the summary, the matching parts of the report (`pickReportParts()`) and the last two questions, not the whole report. Arabic questions are matched to English report words.
5. The same PDF or the same question again is answered from the saved session, without an AI request.

## Limits
| Limit | Value | Where |
|---|---|---|
| PDF size | 30 MB | `types.ts`, nginx |
| Reports / questions per visitor per day | 5 / 30 | the two routes |
| Questions per report | 10 | `types.ts` |
| Chat lifetime | 1 hour after the last message | `types.ts` |

These numbers also appear in the dictionaries (box, errors, FAQ): change both. Daily limits are counted in memory, so a deploy resets them.

The client's other website has the same tool with different wording. Keep the two texts different, so search engines do not see duplicate pages.

## What is stored
- **Server:** report text, summary and answers in `storage/ai-reports/` (`AI_REPORT_DIR`), deleted about an hour after the last question. File names are a hash of the visitor's cookie. Never put this folder inside `UPLOAD_DIR`, which is public. Nothing goes to MySQL.
- **Browser:** summary and chat in `localStorage` (`pi_report_chat`) for one hour.
- The box has `data-clarity-mask`, so Clarity recordings don't show reports.

## Slider rules
Every 5 s. Pauses on mouse hover, keyboard focus and hidden tabs. Stops for good after a touch, any use of the report box, or with reduced motion. Slides stay mounted, so a chat or waiting answer is never lost. The 10-second pop-up waits while the report box is in use.

## Server setup
1. `sudo apt install poppler-utils` (gives `pdftotext`).
2. nginx site: `client_max_body_size 35M;` and, in the proxy block, `proxy_set_header X-Real-IP $remote_addr;` (the daily limits use it).
3. `.env`: `AI_API_URL`, `AI_API_KEY`, `AI_MODEL`. Set a spending limit on the key at the provider.
4. Restart with `pm2 reload propertysnaging --update-env`.

Until the three `AI_*` values are set the page opens, but every analysis ends with "AI busy". Reasons are in the PM2 log under `[ai-report]`.
