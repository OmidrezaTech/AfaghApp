import "server-only";

import type { CSSProperties } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";

export default function HomeDetails() {
  return (
    <section className="home-section home-document-section" data-scroll-reveal>
      <div className="wrap home-document-grid">
        <div>
          <span className="eyebrow">کار شما، مرحله به مرحله روشن است.</span>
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
  );
}
