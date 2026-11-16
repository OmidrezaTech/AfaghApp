import "server-only";

import type { CSSProperties } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";

export default function HomeDetails() {
  return (
    <>
      <section className="home-section home-document-section">
        <div className="wrap home-document-grid">
          <div>
            <span className="eyebrow">مدارک آماده، پیگیری ساده‌تر</span>
            <h2>
              هر بار از اول
              <br />
              اطلاعات‌تان را ننویسید.
            </h2>
            <p>
              اطلاعات و فایل‌های پرکاربرد را در بانک مدارک نگه دارید و برای
              درخواست موردنظرتان بفرستید. هر مدرک کنار گفتگوی همان کار قابل
              پیگیری است.
            </p>
            <ul className="home-document-points">
              <li>
                <Icon name="check" size={18} />
                <span>
                  <strong>متن‌های مهم</strong>اطلاعاتی که لازم است دوباره
                  استفاده کنید.
                </span>
              </li>
              <li>
                <Icon name="check" size={18} />
                <span>
                  <strong>فایل‌های مرتب</strong>مدرک‌ها را با عنوان و گروه مشخص
                  پیدا کنید.
                </span>
              </li>
              <li>
                <Icon name="check" size={18} />
                <span>
                  <strong>ارسال به درخواست مرتبط</strong>خودتان انتخاب می‌کنید
                  کدام اطلاعات را بفرستید.
                </span>
              </li>
            </ul>
            <Link href="/login" className="text-link">
              ورود به بانک مدارک
              <Icon name="arrow" size={18} />
            </Link>
          </div>
          <div
            className="home-vault-visual"
            aria-label="متن‌ها و فایل‌ها در بانک مدارک"
          >
            <div className="home-vault-header">
              <span className="service-icon">
                <Icon name="archive" size={29} />
              </span>
              <div>
                <strong>بانک مدارک شما</strong>
                <small>آماده برای درخواست بعدی</small>
              </div>
            </div>
            <div className="home-vault-tabs">
              <span>متن‌های مهم</span>
              <span>فایل‌های مهم</span>
            </div>
            {[
              { icon: "doc", name: "مدارک شناسایی", meta: "مدارک شخصی" },
              {
                icon: "receipt",
                name: "مدارک پرونده",
                meta: "اطلاعات درخواست",
              },
              { icon: "clip", name: "فایل‌های تکمیلی", meta: "پیوست‌ها" },
            ].map((item, i) => (
              <div
                className="home-vault-file"
                key={item.name}
                style={{ "--file-index": i } as CSSProperties}
              >
                <Icon name={item.icon} size={23} />
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.meta}</small>
                </span>
                <Icon name="check" size={18} />
              </div>
            ))}
            <p>
              <Icon name="send" size={18} />
              انتخاب کنید؛ به گفتگوی درخواست بفرستید.
            </p>
          </div>
        </div>
      </section>
      <section className="home-section home-roles">
        <div className="wrap">
          <div className="home-section-heading centered">
            <div>
              <span className="eyebrow">یک مسیر مشترک، فضای کار مخصوص شما</span>
              <h2>برای سپردن کار یا انجام‌دادنش.</h2>
              <p>هر نقش، ابزارهای متناسب با کار خودش را در اختیار دارد.</p>
            </div>
          </div>
          <div className="home-role-grid">
            {[
              {
                icon: "user",
                title: "برای شما که کارتان را می‌سپارید",
                text: "درخواست بدهید، مدارک بفرستید و نتیجه را از یک فضای مشخص پیگیری کنید.",
                items: [
                  "گفتگوی اختصاصی با اپراتور",
                  "فاکتور و گردش کیف پول",
                  "آرشیو درخواست‌ها و مدارک",
                ],
                href: "/login",
                action: "ثبت درخواست",
              },
              {
                icon: "briefcase",
                title: "برای متخصصان و اپراتورها",
                text: "درخواست‌های مناسب را بپذیرید و از گفتگو تا تحویل، کار را مدیریت کنید.",
                items: [
                  "دریافت و پیگیری کارها",
                  "صدور فاکتور در گفتگو",
                  "گزارش عملکرد و درآمد",
                ],
                href: "/register-operator",
                action: "ثبت‌نام اپراتور",
              },
              {
                icon: "building",
                title: "برای مؤسسه‌ها و تیم‌ها",
                text: "همکاری اعضا، کارهای تیم و گزارش‌های مؤسسه را کنار هم مدیریت کنید.",
                items: [
                  "مدیریت اعضا و قراردادها",
                  "پیگیری سفارش‌های مؤسسه",
                  "گزارش کارکرد و گردش مالی",
                ],
                href: "/register-operator",
                action: "آشنایی و ثبت‌نام",
              },
            ].map((item) => (
              <article key={item.title}>
                <span className="service-icon">
                  <Icon name={item.icon} size={26} />
                </span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
                <ul>
                  {item.items.map((line) => (
                    <li key={line}>
                      <Icon name="check" size={16} />
                      {line}
                    </li>
                  ))}
                </ul>
                <Link href={item.href} className="text-link">
                  {item.action}
                  <Icon name="arrow" size={17} />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
