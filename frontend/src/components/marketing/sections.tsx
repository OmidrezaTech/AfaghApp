import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/Icon";

/** بخش اول — هیرو: لوگو، ارزش پیشنهادی، دو فراخوان اصلی */
export function Hero({
  badge,
  title,
  subtitle,
  primaryCta = { href: "/login", label: "شروع کنید" },
  secondaryCta = { href: "/services", label: "دیدن خدمات" },
  stats,
}: {
  badge: string;
  title: React.ReactNode;
  subtitle: string;
  primaryCta?: { href: string; label: string };
  secondaryCta?: { href: string; label: string };
  /** تصویر/نمای محصول در سمت چپ؛ اگر نبود کادر ویژوالی ساده رندر می‌شود */
  stats?: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden py-20 sm:py-28 lg:py-32">
      {/* پس‌زمینه ملایم */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-l from-transparent via-line to-transparent"
      />
      <div className="wrap grid items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div className="space-y-7 text-right">
          <span className="badge bg-accent/10 text-accent">{badge}</span>
          <h1 className="text-4xl font-black leading-[1.35] sm:text-5xl lg:text-[3.4rem]">{title}</h1>
          <p className="max-w-xl text-[15px] leading-9 text-muted sm:text-base">{subtitle}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link href={primaryCta.href} className="btn-primary !px-6 !py-3 !text-sm">
              {primaryCta.label}
            </Link>
            <Link href={secondaryCta.href} className="btn-ghost !px-6 !py-3 !text-sm">
              {secondaryCta.label}
            </Link>
          </div>
          {stats}
        </div>
        <ProductMock />
      </div>
    </section>
  );
}

/** نمای محصول به‌جای تصویر تزئینی: کارت‌های واقعی UI */
function ProductMock() {
  return (
    <div className="relative">
      <div className="rounded-2xl border border-line bg-panel p-5 shadow-2xl shadow-black/10 sm:p-6">
        <div className="mb-4 flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-danger/60" />
          <span className="h-2.5 w-2.5 rounded-full bg-warn/60" />
          <span className="h-2.5 w-2.5 rounded-full bg-success/60" />
        </div>
        <div className="space-y-3">
          <div className="rounded-xl border border-line bg-panel2 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-bold">استعلام خلافی خودرو</span>
              <span className="badge bg-warn/10 text-warn">در حال اجرا</span>
            </div>
            <div className="mt-3 flex justify-end">
              <div className="max-w-[80%] rounded-xl bg-accent/15 px-3.5 py-2.5 text-[13px] leading-7">
                مدارک خودرو را همین‌جا ارسال کنید
              </div>
            </div>
            <div className="mt-2 flex">
              <div className="max-w-[80%] rounded-xl border border-line bg-panel2 px-3.5 py-2.5 text-[13px] leading-7 text-muted">
                مدارک ارسال شد، تا یک ساعت دیگر نتیجه اعلام می‌شود
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { l: "پرداخت امن", v: "صندوق" },
              { l: "پیگیری", v: "لحظه‌ای" },
              { l: "داوری", v: "منصفانه" },
            ].map((x) => (
              <div key={x.l} className="rounded-xl border border-line bg-panel2 p-3 text-center">
                <div className="text-[11px] text-muted">{x.l}</div>
                <div className="mt-1 text-[13px] font-bold">{x.v}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="absolute -bottom-5 -right-4 hidden rounded-xl border border-line bg-panel px-3.5 py-2.5 shadow-lg sm:block">
        <div className="flex items-center gap-2">
          <Icon name="check" size={16} className="text-success" />
          <span className="text-[13px] font-bold">کار تحویل شد</span>
        </div>
      </div>
    </div>
  );
}

/** بخش عمومی با تیتر و زیرتیتر — برای یکدستی ساختار */
export function Section({
  id,
  eyebrow,
  title,
  lead,
  children,
  className = "",
}: {
  id?: string;
  eyebrow?: string;
  title: string;
  lead?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={`py-20 sm:py-24 lg:py-28 ${className}`}>
      <div className="wrap">
        <header className="mx-auto max-w-2xl space-y-4 text-center">
          {eyebrow && <span className="badge bg-accent/10 text-accent">{eyebrow}</span>}
          <h2 className="text-2xl font-black leading-relaxed sm:text-3xl lg:text-4xl">{title}</h2>
          {lead && <p className="text-[15px] leading-9 text-muted">{lead}</p>}
        </header>
        <div className="mt-12 sm:mt-16">{children}</div>
      </div>
    </section>
  );
}

/** کارت ویژگی با آیکون، عنوان، توضیح */
export function FeatureCard({
  icon,
  title,
  body,
}: {
  icon: string;
  title: string;
  body: string;
}) {
  return (
    <div className="card h-full space-y-3 p-6">
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
        <Icon name={icon} size={20} />
      </span>
      <h3 className="text-[15px] font-bold leading-7">{title}</h3>
      <p className="text-[13px] leading-8 text-muted">{body}</p>
    </div>
  );
}

/** «چطور کار می‌کند» — مراحل با فلش بین آن‌ها */
export function HowItWorks({ steps }: { steps: { title: string; body: string }[] }) {
  return (
    <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((s, i) => (
        <li key={s.title} className="relative card space-y-3 p-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-black text-bg">
              {i + 1}
            </span>
            <h3 className="text-[15px] font-bold">{s.title}</h3>
          </div>
          <p className="text-[13px] leading-8 text-muted">{s.body}</p>
          {i < steps.length - 1 && (
            <span className="absolute -left-2.5 top-1/2 hidden -translate-y-1/2 text-muted lg:block">
              <Icon name="forward" size={16} />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** پرسش و پاسخ — هم برای کاربر و هم برای داده ساختاریافته FAQPage */
export function FaqList({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="reading space-y-3">
      {items.map((f) => (
        <details key={f.q} className="card group p-0">
          <summary className="flex cursor-pointer items-center justify-between gap-4 p-5 text-[15px] font-bold">
            {f.q}
            <Icon
              name="down"
              size={16}
              className="shrink-0 text-muted transition-transform group-open:rotate-180"
            />
          </summary>
          <p className="border-t border-line p-5 text-[13px] leading-9 text-muted">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

/** CTA نهایی — بستن صفحه با یک فراخوان روشن */
export function FinalCta({
  title,
  body,
  cta = { href: "/login", label: "شروع کنید" },
}: {
  title: string;
  body: string;
  cta?: { href: string; label: string };
}) {
  return (
    <section className="py-20 sm:py-24 lg:py-28">
      <div className="wrap-narrow">
        <div className="card flex flex-col items-center gap-5 p-8 text-center sm:p-12 lg:p-16">
          <Image src="/afagh-logo.png" alt="آفاق‌اپ" width={52} height={52} className="rounded-2xl" />
          <h2 className="text-2xl font-black leading-relaxed sm:text-3xl">{title}</h2>
          <p className="max-w-xl text-[15px] leading-9 text-muted">{body}</p>
          <Link href={cta.href} className="btn-primary mt-1 !px-7 !py-3 !text-sm">
            {cta.label}
          </Link>
        </div>
      </div>
    </section>
  );
}