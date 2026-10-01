"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import Image from "next/image";
import { useAuth } from "@/lib/store";

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;
    const home: Record<string, string> = {
      customer: "/app",
      operator: "/operator",
      institute_manager: "/institute",
      support: "/support",
      admin: "/admin",
    };
    router.replace(home[user.role] ?? "/login");
  }, [user, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4">
      <Image src="/afagh-logo.png" alt="آفاق‌اپ" width={80} height={80} className="rounded-2xl" priority />
      <h1 className="text-3xl font-black">آفاق‌اپ</h1>
      <p className="text-muted">پلتفرم هوشمند خدمات اداری</p>
      <a href="/login" className="btn-primary mt-4">ورود / ثبت‌نام</a>
    </div>
  );
}
