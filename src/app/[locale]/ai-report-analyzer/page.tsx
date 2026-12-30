import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AiReportHero } from "@/components/ai-report/AiReportHero";
import { CtaBand } from "@/components/home/CtaBand";
import { Faq } from "@/components/pages/Faq";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { isLocale, localePath } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { webApplicationSchema } from "@/lib/schema";
import { buildMetadata } from "@/lib/seo";

const path = "/ai-report-analyzer/";
export const revalidate = 3600;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDictionary(locale).aiReport;
  return buildMetadata({ locale, path, title: t.metaTitle, description: t.metaDescription });
}

/** Upload a snagging report, see the defects by severity and ask questions. See docs/ai-report.md. */
export default async function AiReportPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);
  const t = dict.aiReport;
  const url = localePath(locale, path);
  return (
    <>
      {/* Not a <section>: the scroll animation of sections would break the sticky text */}
      <div className="border-b border-line">
        <AiReportHero
          locale={locale}
          dict={dict}
          breadcrumbs={<Breadcrumbs items={[{ name: dict.common.home, url: localePath(locale, "/") }, { name: t.breadcrumb, url }]} />}
        />
      </div>

      <section className="bg-white py-16 md:py-24">
        <Container className="grid gap-12 lg:grid-cols-[1.3fr_1fr] lg:gap-20">
          <div className="flex flex-col gap-5">
            <SectionHeading title={t.page.whyTitle} />
            {t.page.whyParagraphs.map((p) => (
              <p key={p} className="max-w-2xl text-lg leading-relaxed text-muted">{p}</p>
            ))}
          </div>
          <div className="self-start rounded-[24px] border border-line bg-mist p-6 md:p-8">
            <h3 className="font-display text-xl font-extrabold">{t.page.examplesTitle}</h3>
            <ul className="mt-5 flex flex-col gap-3">
              {t.page.examples.map((q) => (
                <li key={q} className="w-fit rounded-2xl rounded-ss-sm bg-white px-4 py-3 shadow-sm">{q}</li>
              ))}
            </ul>
          </div>
        </Container>
      </section>

      <section className="bg-ink py-16 text-white md:py-24">
        <Container className="flex flex-col gap-10">
          <SectionHeading title={t.page.stepsTitle} />
          <ol className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {t.page.steps.map((s, i) => (
              <li key={s.title} className="flex flex-col gap-3 border-t border-white/20 pt-5">
                <span aria-hidden="true" className="font-display text-xl font-extrabold tabular-nums text-brand-light">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="font-display text-xl font-extrabold">{s.title}</h3>
                <p className="leading-relaxed text-zinc-300">{s.text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <Faq title={t.page.faqTitle} text={t.page.faqText} items={t.page.faqs} />
      <CtaBand dict={dict} quoteHref={`${localePath(locale, "/")}#quote`} />
      <JsonLd data={webApplicationSchema({ name: t.breadcrumb, description: t.metaDescription, url, inLanguage: locale })} />
    </>
  );
}
