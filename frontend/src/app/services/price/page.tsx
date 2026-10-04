import type { Metadata } from "next";
import Link from "next/link";
import PublicShell from "@/components/PublicShell";
import Icon from "@/components/Icon";
import { getServices, getSite, getStats } from "@/lib/publicApi";
import { money } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  return {
    title: `تعرفه‌ها و مدل پرداخت | ${site.siteName}`,
    description: `نرخنامه شفاف خدمات ${site.siteName}؛ پرداخت به ازای هر خدمت، بدون اشتراک و بدون هزینه ثبت‌نام.`,
    alternates: { canonical: "/services/price" },
    openGraph: {
      title: `تعرفه‌ها | ${site.siteName}`,
      type: "website",
      locale: "fa_IR",
    },
  };
}

const MODELS = [
  {
    t: "ثبت‌نام رایگان",
    d: "ساخت حساب و ثبت سفارش هیچ هزینه‌ای ندارد. فقط وقتی خدمت انجام شد پرداخت می‌کنید.",
    icon: "check",
  },
  {
    t: "پرداخت به ازای هر خدمت",
    d: "برای هر سفارش جداگانه فاکتور صادر می‌شود؛ مبلغ فاکتور بر اساس حجم کار تعیین می‌شود.",
    icon: "card",
  },
  {
    t: "بدون اشتراک",
    d: "ماهانه پولی نمی‌دهید و قراردادی نمی‌بندید؛ فقط هر سفارشی که می‌خواهید ثبت می‌کنید.",
    icon: "x",
  },
  {
    t: "پرداخت امن",
    d: "پول شما در صندوق اختصاصی نگه داشته می‌شود و فقط پس از تأیید نهایی به اپراتور می‌رسد.",
    icon: "lock",
  },
];

export default async function PricePage() {
  const [services, site, stats] = await Promise.all([
    getServices(),
    getSite(),
    getStats(),
  ]);
  const allItems = services.flatMap((s) => s.items);
  const min = allItems.length ? Math.min(...allItems.map((i) => i.price)) : 0;
  const max = allItems.length ? Math.max(...allItems.map((i) => i.price)) : 0;

  return (
    <PublicShell>
      <div className="space-y-10">
        <header className="space-y-3">
          <h1 className="text-3xl font-semibold">تعرفه‌ها و مدل پرداخت</h1>
          <p className="max-w-2xl text-sm leading-8 text-muted">
            مخفی نمی‌کنیم: هزینه‌ها از ابتدا مشخص است. ثبت‌نام رایگان است و
            پرداخت فقط بعد از انجام خدمت انجام می‌شود.
          </p>
        </header>

        {/* مدل قیمت‌گذاری */}
        <section className="grid gap-4 sm:grid-cols-2">
          {MODELS.map((m) => (
            <div key={m.t} className="card space-y-2.5 p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 text-accent">
                <Icon name={m.icon} size={18} />
              </span>
              <h2 className="text-sm font-bold">{m.t}</h2>
              <p className="text-xs leading-7 text-muted">{m.d}</p>
            </div>
          ))}
        </section>

        {/* بازه قیمت */}
        {allItems.length > 0 && (
          <section className="card space-y-2 p-6">
            <h2 className="text-lg font-semibold">بازه قیمت خدمات</h2>
            <p className="text-sm text-muted">
              از <b className="text-ink">{money(min)}</b> تا{" "}
              <b className="text-ink">{money(max)}</b> برای{" "}
              <b className="text-ink">
                {allItems.length.toLocaleString("fa-IR")}
              </b>{" "}
              خدمت در{" "}
              <b className="text-ink">
                {services.length.toLocaleString("fa-IR")}
              </b>{" "}
              دسته.
            </p>
            <p className="text-[11px] text-muted">
              این مبالغ پایه هستند و مبلغ نهایی بر اساس جزئیات کار در فاکتور
              رسمی سفارش اعلام می‌شود.
            </p>
          </section>
        )}

        {/* نرخنامه کامل */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">نرخنامه کامل</h2>
          {services.map((s) => (
            <div key={s.id} className="card space-y-3 p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">{s.name}</h3>
                <Link
                  href={`/services/${s.slug}`}
                  className="text-xs text-accent hover:underline"
                >
                  جزئیات
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="data-table min-w-[420px]">
                  <thead className="text-xs text-muted">
                    <tr className="border-b border-line">
                      <th className="p-2 text-right font-medium">خدمت</th>
                      <th className="p-2 text-left font-medium">قیمت پایه</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.items.map((i) => (
                      <tr
                        key={i.id}
                        className="border-b border-line/50 last:border-0"
                      >
                        <td className="p-2">{i.name}</td>
                        <td className="whitespace-nowrap p-2 text-left font-semibold">
                          {money(i.price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </section>

        {/* چرا پول شما امن است */}
        <section className="card space-y-3 p-6">
          <h2 className="text-lg font-semibold">پول شما کجاست؟</h2>
          <ol className="space-y-2.5 text-sm leading-7 text-muted">
            <li>
              ۱. پس از پرداخت، مبلغ در صندوق اختصاصی همان سفارش نگه داشته می‌شود
              — نه حساب شما، نه حساب اپراتور.
            </li>
            <li>
              ۲. اپراتور کار را انجام می‌دهد و خروجی را در گفتگوی سفارش تحویل
              می‌دهد.
            </li>
            <li>
              ۳. فقط پس از اینکه شما خروجی را تأیید کردید، مبلغ به کیف پول
              اپراتور منتقل می‌شود.
            </li>
            <li>
              ۴. اگر راضی نبودید، پرونده شکایت به پشتیبانی می‌رود و رأی منصفانه
              صادر می‌شود.
            </li>
          </ol>
        </section>

        {/* آمار واقعی */}
        {stats.orders > 0 && (
          <section className="card space-y-2 p-6">
            <h2 className="text-lg font-semibold">فعالیت واقعی پلتفرم</h2>
            <p className="text-sm text-muted">
              تا امروز{" "}
              <b className="text-ink">{stats.orders.toLocaleString("fa-IR")}</b>{" "}
              سفارش ثبت شده و{" "}
              <b className="text-ink">
                {stats.ordersDone.toLocaleString("fa-IR")}
              </b>{" "}
              سفارش تحویل داده شده است.
            </p>
          </section>
        )}

        <div className="flex flex-wrap gap-3">
          <Link href="/login" className="btn-primary !px-5 !py-2.5">
            ثبت‌نام رایگان
          </Link>
          <Link href="/contact" className="btn-ghost !px-5 !py-2.5">
            سؤالی دارم
          </Link>
        </div>

        <p className="text-[11px] text-muted">
          واحد پول: تومان · {site.siteName}
        </p>
      </div>
    </PublicShell>
  );
}
