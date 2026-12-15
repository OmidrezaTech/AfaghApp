import { Redirect, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { canOpen, type Role } from "./access";
import { recheckSession, useSession } from "./session";
import { Action, Page, Skeleton, State } from "@/ui/native";

export function Guard({ roles, permission, children }: { roles?: Role[]; permission?: string; children: ReactNode }) {
  const router = useRouter();
  const { status, user } = useSession();
  if (status === "loading") return <Page><Skeleton /></Page>;
  if (status === "needs-online") return <Page>
    <State title="تأیید نشست نیاز به اتصال دارد" retry={() => void recheckSession()} />
    <Action label="مشاهدهٔ خدمات" variant="secondary" onPress={() => router.replace("/services")} />
    <Action label="ورود با شمارهٔ همراه" variant="secondary" onPress={() => router.push("/login")} />
  </Page>;
  if (!user) return <Redirect href="/login" />;
  if (user.status !== "active") return <Redirect href="/pending" />;
  if (!roles) return children;
  if (!canOpen(user, status === "verified", roles, permission)) {
    return <Page>
      <State title="دسترسی به این بخش مجاز نیست" icon="lock-closed-outline" />
      <Action label="بازگشت به حساب" variant="secondary" onPress={() => router.replace("/account")} />
    </Page>;
  }
  return children;
}
