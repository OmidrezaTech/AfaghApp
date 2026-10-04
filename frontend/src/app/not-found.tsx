import Link from "next/link";
import Icon from "@/components/Icon";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-5 text-center">
      <span className="eyebrow" dir="ltr">
        404
      </span>
      <span className="empty-icon">
        <Icon name="search" size={23} />
      </span>
      <h1 className="page-title">این صفحه پیدا نشد</h1>
      <p className="max-w-sm text-sm leading-7 text-muted">
        ممکن است نشانی تغییر کرده باشد. از صفحه اصلی ادامه دهید.
      </p>
      <Link href="/" className="btn-primary mt-2">
        بازگشت به صفحه اصلی
        <Icon name="back" size={15} />
      </Link>
    </main>
  );
}
