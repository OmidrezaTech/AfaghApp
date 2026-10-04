"use client";

import Image from "next/image";
import { useAuth } from "@/lib/store";
import { useRouter } from "next/navigation";

export default function PendingPage() {
  const { user, logout } = useAuth();
  const router = useRouter();

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <Image
        src="/afagh-logo.png"
        alt="آفاق‌اپ"
        width={64}
        height={64}
        className="rounded-xl"
      />
      <h1 className="page-title ">در انتظار تایید ادمین</h1>
      <p className="text-sm leading-7 text-muted">
        {user?.role === "customer"
          ? "حساب شما در حال بررسی است."
          : "ثبت‌نام شما ثبت شد. پس از بررسی مدارک و تایید ادمین، می‌توانید وارد پنل خود شوید. نتیجه از طریق پیامک اطلاع داده می‌شود."}
      </p>
      <button
        className="btn-ghost"
        onClick={() => {
          logout();
          router.replace("/login");
        }}
      >
        بازگشت به صفحه ورود
      </button>
    </div>
  );
}
