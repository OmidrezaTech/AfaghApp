"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/store";
import { Spinner } from "@/components/ui";

const HOME_BY_ROLE: Record<string, string> = {
  customer: "/app",
  operator: "/operator",
  institute_manager: "/institute",
  support: "/admin",
  admin: "/admin",
};

export default function PwaLaunchPage() {
  const router = useRouter();
  const { token, user } = useAuth();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const unsubscribe = useAuth.persist.onFinishHydration(() => setHydrated(true));
    setHydrated(useAuth.persist.hasHydrated());
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!token || !user || user.status === "rejected") {
      router.replace("/login");
      return;
    }
    router.replace(HOME_BY_ROLE[user.role] ?? "/login");
  }, [hydrated, token, user, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-panel">
      <Image src="/afagh-logo.png" alt="آفاق‌اپ" width={72} height={72} priority />
      <Spinner label="در حال باز کردن آفاق‌اپ..." />
    </div>
  );
}
