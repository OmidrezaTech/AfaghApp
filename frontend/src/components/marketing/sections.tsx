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
    <section className="relative overflow-hidden border-b border-line bg-panel py-14 sm:py-20 lg:py-24">
      <div className="wrap grid items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div className="space-y-7 text-right">
          <span className="badge bg-accent/10 text-accent">{badge}</span>
          <h1 className="text-3xl font-semibold leading-[1.6] sm:text-4xl lg:text-[2.8rem]">
            {title}
          </h1>
          <p className="max-w-xl text-sm leading-8 text-muted sm:text-[15px]">
            {subtitle}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link href={primaryCta.href} className="btn-primary btn-lg">
              {primaryCta.label}
            </Link>
            <Link href={secondaryCta.href} className="btn-ghost btn-lg">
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
    <div
      className="overflow-hidden rounded-xl border border-line bg-panel shadow-soft"
      aria-label="نمونه نمای سفارش در آفاق"
    >
      <div className="flex items-center justify-between border-b border-line bg-panel2/40 px-4 py-3">
        <div className="flex items-center gap-2">
          <Image
            src="/afagh-logo.png"
            alt=""
            width={22}
            height={22}
            className="rounded-md"
          />
          <span className="text-xs font-medium">فضای کار آفاق</span>
        </div>
        <span className="text-[10px] text-muted">پیش‌نمایش محصول</span>
      </div>
      <div className="flex">
        <div className="hidden w-28 shrink-0 space-y-1 border-l border-line bg-bg/60 p-2.5 sm:block">
          {[
            { icon: "chat", label: "گفتگوها", active: true },
            { icon: "archive", label: "مدارک" },
            { icon: "wallet", label: "کیف پول" },
            { icon: "headset", label: "پشتیبانی" },
          ].map((item) => (
            <div
              key={item.label}
              className={`flex items-center gap-2 rounded-md px-2 py-2 text-[10px] ${item.active ? "bg-accent/10 text-accent" : "text-muted"}`}
            >
              <Icon name={item.icon} size={13} />
              {item.label}
            </div>
          ))}
        </div>
        <div className="min-w-0 flex-1 p-4 sm:p-5">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold">استعلام خلافی خودرو</h3>
              <p className="mt-1 text-[10px] text-muted">
                گفتگوی اختصاصی سفارش
              </p>
            </div>
            <span className="badge bg-accent/10 text-accent">
              <span className="status-dot" />
              در حال انجام
            </span>
          </div>
          <div className="flex flex-wrap gap-2 border-b border-line pb-4 text-[10px] text-muted">
            <span className="flex items-center gap-1">
              <Icon name="check" size={12} className="text-success" />
              ثبت درخواست
            </span>
            <Icon name="forward" size={11} />
            <span className="flex items-center gap-1">
              <Icon name="check" size={12} className="text-success" />
              پرداخت امن
            </span>
            <Icon name="forward" size={11} />
            <span className="text-accent">انجام خدمت</span>
          </div>
          <div className="space-y-4 py-5">
            <p className="text-center text-[10px] text-muted">نمونه گفتگو</p>
            <div className="flex items-start gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-line text-muted">
                <Icon name="user" size={12} />
              </span>
              <div className="max-w-[90%] rounded-lg border border-line bg-bg px-3 py-2 text-xs leading-7">
                سلام، لطفاً مدارک خودرو را ارسال کنید.
                <span className="block text-[9px] text-muted">
                  اپراتور آفاق
                </span>
              </div>
            </div>
            <div className="mr-6 rounded-lg bg-accent/5 px-3 py-2 text-xs leading-7">
              <span>مدارک ارسال شد. ممنون از شما.</span>
              <div className="mt-2 flex items-center gap-2 rounded-md border border-accent/15 bg-panel p-2">
                <Icon name="doc" size={16} className="text-accent" />
                <span className="text-[10px] text-muted">مدارک خودرو.pdf</span>
                <Icon name="check" size={12} className="mr-auto text-success" />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-muted">
            <Icon name="clip" size={14} />
            <span className="flex-1 text-[10px]">پیام خود را بنویسید...</span>
            <span className="rounded-md bg-brand p-1.5 text-bg">
              <Icon name="send" size={12} />
            </span>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 border-t border-line bg-panel2/30 px-4 py-2.5 text-[10px] text-muted">
        <Icon name="lock" size={12} />
        مبلغ سفارش تا تأیید شما در صندوق امانی می‌ماند.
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
    <section id={id} className={`py-12 sm:py-16 lg:py-20 ${className}`}>
      <div className="wrap">
        <header className="max-w-2xl space-y-3">
          {eyebrow && (
            <span className="badge bg-accent/10 text-accent">{eyebrow}</span>
          )}
          <h2 className="text-xl font-semibold leading-relaxed sm:text-2xl lg:text-3xl">
            {title}
          </h2>
          {lead && <p className="text-[15px] leading-9 text-muted">{lead}</p>}
        </header>
        <div className="mt-7 sm:mt-9">{children}</div>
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
    <div className="h-full space-y-3 border-t border-line py-5">
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
        <Icon name={icon} size={20} />
      </span>
      <h3 className="text-[15px] font-bold leading-7">{title}</h3>
      <p className="text-[13px] leading-8 text-muted">{body}</p>
    </div>
  );
}

/** «چطور کار می‌کند» — مراحل با فلش بین آن‌ها */
export function HowItWorks({
  steps,
}: {
  steps: { title: string; body: string }[];
}) {
  return (
    <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((s, i) => (
        <li
          key={s.title}
          className="relative space-y-3 border-t border-line py-5"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-semibold text-bg">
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
    <div className="reading divide-y divide-line border-y border-line">
      {items.map((f) => (
        <details key={f.q} className="group">
          <summary className="flex cursor-pointer items-center justify-between gap-4 p-5 text-[15px] font-bold">
            {f.q}
            <Icon
              name="down"
              size={16}
              className="shrink-0 text-muted transition-transform group-open:rotate-180"
            />
          </summary>
          <p className="px-5 pb-5 text-sm leading-8 text-muted">{f.a}</p>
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
    <section className="py-12 sm:py-16 lg:py-20">
      <div className="wrap-narrow">
        <div className="card flex flex-col items-center gap-5 p-8 text-center sm:p-12 lg:p-16">
          <Image
            src="/afagh-logo.png"
            alt="آفاق‌اپ"
            width={52}
            height={52}
            className="rounded-xl"
          />
          <h2 className="text-2xl font-semibold leading-relaxed sm:text-3xl">
            {title}
          </h2>
          <p className="max-w-xl text-[15px] leading-9 text-muted">{body}</p>
          <Link
            href={cta.href}
            className="btn-primary mt-1 !px-7 !py-3 !text-sm"
          >
            {cta.label}
          </Link>
        </div>
      </div>
    </section>
  );
}
