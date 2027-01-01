import { Container } from "@/components/ui/Container";
import { ButtonLink } from "@/components/ui/Button";
import type { Dictionary } from "@/i18n/dictionaries";
import { localePath, type Locale } from "@/i18n/config";
import { getSettings, waLink } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { ReportAnalyzer } from "./ReportAnalyzer";

/**
 * Heading and text beside the report box, the same on the homepage (slide 2) and on /ai-report-analyzer/.
 * `slide`: the homepage has its H1 on the first slide, so this one is an H2.
 */
export async function AiReportHero({ locale, dict, slide = false, breadcrumbs }: { locale: Locale; dict: Dictionary; slide?: boolean; breadcrumbs?: React.ReactNode }) {
  const cfg = await getSettings();
  const t = dict.aiReport;
  const Heading = slide ? "h2" : "h1";
  return (
    <div className="flex items-center bg-mist">
      {/* Slide: room for the slider buttons below, and for the floating call buttons at the end edge */}
      <Container className={cn("grid grid-cols-[minmax(0,1fr)] items-center gap-x-14 gap-y-8 lg:grid-cols-[1fr_minmax(0,34rem)]", slide ? "pb-28 pt-8 md:pb-36 md:pt-12 lg:pe-28 2xl:pe-32" : "py-10 md:py-14 lg:pe-28 2xl:pe-32")}>
        <div className={cn("flex max-w-2xl flex-col gap-5", !slide && "lg:sticky lg:top-28 lg:self-start lg:py-6")}>
          {breadcrumbs}
          <p className="flex items-center gap-3 text-[13px] font-semibold uppercase tracking-[0.2em] text-brand-dark">
            <span aria-hidden="true" className="h-px w-8 bg-brand" />
            {t.kicker}
          </p>
          <Heading className="font-display text-[clamp(1.75rem,3.6vw,2.75rem)] font-extrabold leading-[1.1] tracking-[-0.03em] text-balance">
            {/* Hyphenated words ("AI-Powered") stay on one line */}
            {t.title.split(/(\S+-\S+)/).map((part, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{part}</span> : part))}
          </Heading>
          <p className="-mt-1 font-display text-xl font-bold leading-snug tracking-[-0.01em] text-balance md:text-2xl">{t.hook}</p>
          {/* Left out on phones in the slider: it would make both slides taller than the first one needs */}
          <p className={cn("max-w-lg text-lg leading-relaxed text-muted", slide && "max-md:hidden")}>{t.intro}</p>
          <div className="flex flex-wrap gap-3 max-lg:hidden">
            <ButtonLink href={slide ? "#quote" : `${localePath(locale, "/")}#quote`} variant="cta" size="lg" className="rounded-full">{t.book}</ButtonLink>
            {slide ? <ButtonLink href={localePath(locale, "/ai-report-analyzer/")} variant="outline" size="lg" className="rounded-full">{t.tryIt}</ButtonLink> : null}
          </div>
        </div>
        <ReportAnalyzer t={{ box: t.box, errors: t.errors }} locale={locale} waHref={waLink(cfg, t.box.ctaWaMessage)} compact={slide} />
      </Container>
    </div>
  );
}
