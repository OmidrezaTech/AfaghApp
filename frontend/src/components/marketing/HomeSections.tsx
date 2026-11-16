import "server-only";

import Link from "next/link";
import Icon from "@/components/Icon";
import HomeDetails from "@/components/marketing/HomeDetails";
import { FaqList } from "@/components/marketing/sections";

/** Static product copy stays on the server; search and the walkthrough remain interactive. */
export default function HomeSections({
  stats,
  faq,
}: {
  stats: { v: string; l: string }[];
  faq: { q: string; a: string }[];
}) {
  return (
    <>
      <section className="home-section">
        <div className="wrap">
          <div className="home-section-heading">
            <div>
              <span className="eyebrow">یک فضای کار، همهٔ جزئیات</span>
              <h2>پیگیری کنید، بدون سردرگمی.</h2>
            </div>
            <Link href="/login" className="text-link">
              ورود به فضای کار
              <Icon name="arrow" size={17} />
            </Link>
          </div>
          <div className="home-benefits">
            <div className="benefit-featured">
              <span className="service-icon">
                <Icon name="chat" size={25} />
              </span>
              <h3>هر درخواست، یک گفتگوی مشخص.</h3>
              <p>
                پیام، فایل، فاکتور و نتیجهٔ هر کار کنار هم است. برای پیدا کردن
                جزئیات، بین چند جا نگردید.
              </p>
              <div className="benefit-mini-message">
                <Icon name="doc" size={23} />
                <span>
                  پیام‌ها و مدارک درخواست شما
                  <small>همیشه در صفحهٔ همان سفارش</small>
                </span>
                <Icon name="check" size={18} />
              </div>
            </div>
            <div>
              <span className="service-icon">
                <Icon name="wallet" size={25} />
              </span>
              <h3>حساب هزینه‌ها دست شماست.</h3>
              <p>
                فاکتور را قبل از پرداخت ببینید. موجودی و ریز تراکنش‌ها را از کیف
                پول پیگیری کنید.
              </p>
              <Link href="/services/price" className="text-link">
                مشاهدهٔ نرخنامه
                <Icon name="arrow" size={17} />
              </Link>
            </div>
            <div>
              <span className="service-icon">
                <Icon name="headset" size={25} />
              </span>
              <h3>اگر مسئله‌ای پیش آمد، همراه دارید.</h3>
              <p>
                از پنل درخواست پشتیبانی بدهید و در صورت نیاز، مشکل سفارش را برای
                بررسی ثبت کنید.
              </p>
              <Link href="/contact" className="text-link">
                راه‌های ارتباط
                <Icon name="arrow" size={17} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <HomeDetails />

      {stats.length > 0 && (
        <section className="home-stats" aria-label="آمار فعالیت آفاق">
          <div className="wrap">
            {stats.map((stat) => (
              <div key={stat.l}>
                <strong>{stat.v}</strong>
                <span>{stat.l}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="home-section home-faq" id="faq">
        <div className="wrap home-faq-grid">
          <div>
            <span className="eyebrow">پیش از شروع</span>
            <h2>شاید سؤال شما هم باشد.</h2>
            <p>پاسخ چند سؤال پرتکرار را اینجا بخوانید.</p>
            <Link href="/contact" className="text-link">
              سؤال دیگری دارید؟
              <Icon name="arrow" size={17} />
            </Link>
          </div>
          <FaqList items={faq} />
        </div>
      </section>

      <section className="home-section home-final-section">
        <div className="wrap">
          <div className="home-final-cta">
            <div>
              <span>وقت شما برای کارهای مهم‌تر است.</span>
              <h2>اولین کار را به آفاق بسپارید.</h2>
              <p>خدمت را انتخاب کنید؛ ادامهٔ مسیر را با هم پیش می‌بریم.</p>
            </div>
            <Link href="/login" className="btn-primary btn-lg">
              شروع یک درخواست
              <Icon name="arrow" size={19} />
            </Link>
          </div>
          <div className="home-operator-cta">
            <span>
              <Icon name="briefcase" size={20} />
              در انجام خدمات اداری تخصص دارید؟
            </span>
            <Link href="/register-operator">
              به جمع اپراتورهای آفاق بپیوندید
              <Icon name="arrow" size={17} />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
