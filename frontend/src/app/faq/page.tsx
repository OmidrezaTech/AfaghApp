import type { Metadata } from "next";
import PublicShell from "@/components/PublicShell";
import AfBreadcrumb, { homeCrumb } from "@/components/marketing/AfBreadcrumb";
import { FaqList } from "@/components/marketing/AfBlocks";
import JsonLd from "@/components/marketing/JsonLd";
import { questions } from "@/lib/landingContent";
import { getLanding } from "@/lib/publicApi";

export const metadata: Metadata = {
  title: "سوالات متداول درباره سفارش، تعرفه و پرداخت | آفاق",
  description:
    "پاسخ کامل پرسش‌های کافی‌نت آنلاین آفاق درباره ثبت درخواست، هزینه، مدارک، پرداخت، پیگیری و تحویل سفارش.",
  alternates: { canonical: "/faq" },
};

export default async function FaqPage() {
  const saved = await getLanding();
  const published = saved?.content.find((block) => block.type === "Faq")?.props
    .questions;
  const full = published?.length ? published : questions;
  return (
    <PublicShell>
      <AfBreadcrumb
        items={[homeCrumb, { href: "/faq", label: "سوالات متداول" }]}
      />
      <article className="af-faq-page">
        <h1>سوالات متداول</h1>
        <p className="af-lead">
          هرچه برای ثبت سفارش، بررسی تعرفه و دریافت نتیجه باید بدانید.
        </p>
        <FaqList questions={full} firstOpen />
      </article>
      <JsonLd
        value={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: full.map(({ q, a }) => ({
            "@type": "Question",
            name: q,
            acceptedAnswer: { "@type": "Answer", text: a },
          })),
        }}
      />
    </PublicShell>
  );
}
