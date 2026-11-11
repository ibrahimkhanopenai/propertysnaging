# 2026-11-11-001 — About us photo replaced

**Agent/Author:** Claude Code
**Task:** Use `about-us.png` as the About us photo (homepage + /about-us/), shorter on the homepage, not cropped.

## What changed
- New photo saved as JPEG (1600×900, ~147 KB) over `public/images/about/property-handover.jpg`.
- Photo frame is now 16:9 on the homepage (was 4:5) and on /about-us/ (was 4:3), so the photo isn't cropped. /about-us/ uses a new `imageWide` prop on `PageHero`; other pages keep 4:3.

## Files touched
- public/images/about/property-handover.jpg
- src/components/home/AboutSection.tsx
- src/components/pages/PageHero.tsx, ContentPage.tsx
- docs/assumptions-and-todo.md (About photo TODO ticked)

## Decisions & why
- Same file name (AGENTS.md §5.10), so the URL and legacy redirects don't change.

## Follow-ups / known issues
- After overwriting an image with the same name, delete `.next/cache/images` on that server or the old photo keeps showing. Admin → Images uploads are not affected.
- `about-us.png` is still in the repo root (untracked): delete it or move it out.
