import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AiReportHero } from "@/components/ai-report/AiReportHero";
import { CtaBand } from "@/components/home/CtaBand";
import { Faq } from "@/components/pages/Faq";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { Container } from "@/components/ui/Container";
import { Icon, type IconName } from "@/components/ui/Icon";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { isLocale, localePath } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { webApplicationSchema } from "@/lib/schema";
import { buildMetadata } from "@/lib/seo";

const path = "/ai-report-analyzer/";
export const revalidate = 3600;

/** One per item of `aiReport.page.features` ("whatsapp" is a plain speech bubble) */
const featureIcons: IconName[] = ["spark", "whatsapp", "bolt", "clock", "home"];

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
          <SectionHeading title={t.page.featuresTitle} />
          <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {t.page.features.map((f, i) => (
              <li key={f.title} className="flex flex-col gap-3 border-t border-white/20 pt-5">
                <Icon name={featureIcons[i]} size={26} className="text-brand-light" />
                <h3 className="font-display text-xl font-extrabold">{f.title}</h3>
                <p className="leading-relaxed text-zinc-300">{f.text}</p>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <Faq title={t.page.faqTitle} text={t.page.faqText} items={t.page.faqs} />
      <CtaBand dict={dict} quoteHref={`${localePath(locale, "/")}#quote`} />
      <JsonLd data={webApplicationSchema({ name: t.breadcrumb, description: t.metaDescription, url, inLanguage: locale })} />
    </>
  );
}
