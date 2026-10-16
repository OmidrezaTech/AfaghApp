import type { Metadata } from "next";
import Link from "next/link";
import PublicShell from "@/components/PublicShell";
import Icon from "@/components/Icon";
import { getServices, getSite } from "@/lib/publicApi";
import { money } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  return {
    title: `قیمت خدمات | ${site.siteName}`,
    description: `قیمت پایه خدمات ${site.siteName} را ببینید. مبلغ نهایی در فاکتور هر سفارش، پیش از شروع کار اعلام می‌شود.`,
    alternates: { canonical: "/services/price" },
    openGraph: {
      title: `قیمت خدمات | ${site.siteName}`,
      type: "website",
      locale: "fa_IR",
    },
  };
}

const MODELS = [
  {
    t: "ثبت‌نام رایگان",
    d: "ساخت حساب و فرستادن درخواست هزینه‌ای ندارد. هزینه هر سفارش در فاکتور آن اعلام می‌شود.",
    icon: "check",
  },
  {
    t: "فاکتور برای هر سفارش",
    d: "اپراتور درخواست را بررسی می‌کند و پیش از شروع کار، فاکتور همان سفارش را می‌فرستد.",
    icon: "card",
  },
  {
    t: "بدون اشتراک",
    d: "برای استفاده از خدمات، اشتراک ماهانه لازم نیست؛ هزینه را بر اساس فاکتور هر سفارش می‌پردازید.",
    icon: "x",
  },
  {
    t: "پیش از پرداخت بررسی کنید",
    d: "شرح خدمت، مبلغ و روش پرداخت را در فاکتور بخوانید و بعد پرداخت را انجام دهید.",
    icon: "check",
  },
];

export default async function PricePage() {
  const [services, site] = await Promise.all([
    getServices(),
    getSite(),
  ]);
  const allItems = services.flatMap((s) => s.items);
  const min = allItems.length ? Math.min(...allItems.map((i) => i.price)) : 0;
  const max = allItems.length ? Math.max(...allItems.map((i) => i.price)) : 0;

  return (
    <PublicShell>
      <div className="space-y-12 sm:space-y-16">
        <header className="marketing-hero -mx-5 -mt-8 space-y-4 border-b border-line px-5 py-12 text-center sm:-mx-8 sm:-mt-12 sm:px-8 sm:py-16">
          <span className="marketing-kicker">قیمت‌گذاری روشن</span>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">قیمت خدمات را پیش از ثبت سفارش ببینید</h1>
          <p className="mx-auto max-w-2xl text-sm leading-8 text-muted sm:text-base">
            این‌ها قیمت‌های پایه‌اند. اگر جزئیات سفارش روی هزینه اثر بگذارد، اپراتور مبلغ نهایی را در فاکتور اعلام می‌کند.
          </p>
          <p className="text-xs text-muted">بدون اشتراک ماهانه · فاکتور پیش از شروع کار</p>
        </header>

        {/* مدل قیمت‌گذاری */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MODELS.map((m) => (
            <div key={m.t} className="marketing-card space-y-3 p-5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/10 text-accent">
                <Icon name={m.icon} size={18} />
              </span>
              <h2 className="text-sm font-bold">{m.t}</h2>
              <p className="text-xs leading-7 text-muted">{m.d}</p>
            </div>
          ))}
        </section>

        {/* بازه قیمت */}
        {allItems.length > 0 && (
          <section className="marketing-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-7">
            <div>
              <h2 className="text-lg font-bold">بازه قیمت پایه</h2>
              <p className="mt-1 text-sm text-muted">برای {allItems.length.toLocaleString("fa-IR")} خدمت در {services.length.toLocaleString("fa-IR")} دسته</p>
            </div>
            <p className="text-xl font-bold text-accent sm:text-2xl">{money(min)} <span className="px-1 text-sm text-muted">تا</span> {money(max)}</p>
          </section>
        )}

        {/* نرخنامه کامل */}
        <section className="space-y-6">
          <header className="space-y-2 text-center">
            <span className="marketing-kicker">نرخنامه</span>
            <h2 className="text-2xl font-bold">قیمت پایه هر خدمت</h2>
            <p className="text-sm leading-7 text-muted">برای دیدن توضیحات هر خدمت، عنوان دسته را باز کنید.</p>
          </header>
          <div className="grid gap-5 lg:grid-cols-2">
            {services.map((s) => (
              <section key={s.id} className="marketing-card overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-line bg-panel2/60 px-5 py-4">
                  <div>
                    <h3 className="text-base font-bold">{s.name}</h3>
                    <p className="mt-1 text-xs text-muted">{s.items.length.toLocaleString("fa-IR")} خدمت</p>
                  </div>
                  <Link href={`/services/${s.slug}`} className="btn-ghost btn-sm">جزئیات دسته</Link>
                </div>
                {s.items.length ? <ul className="divide-y divide-line px-5">
                  {s.items.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-4 py-3.5 text-sm">
                      <span className="min-w-0">{i.name}</span>
                      <span className="shrink-0 font-bold text-accent">{money(i.price)}</span>
                    </li>
                  ))}
                </ul> : <p className="p-5 text-sm text-muted">هنوز خدمتی در این دسته ثبت نشده است.</p>}
              </section>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/login" className="btn-primary btn-lg">ثبت درخواست</Link>
          <Link href="/contact" className="btn-ghost btn-lg">پرسشی دارید؟</Link>
        </div>

        <p className="text-[11px] text-muted">
          واحد پول: تومان · {site.siteName}
        </p>
      </div>
    </PublicShell>
  );
}
