import { Stack, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { canOpen } from "@/auth/access";
import { Guard } from "@/auth/guard";
import { useSession } from "@/auth/session";
import { Item } from "@/ui/native";
import { officeMenu, officeSections } from "./navigation";

export function OfficePage({ section, children }: { section: keyof typeof officeSections; children: ReactNode }) {
  const { permission, label, also } = officeSections[section] as { permission: string; label: string; also?: string };
  return <Guard roles={["admin", "support"]} permission={permission}>
    <Stack.Screen options={{ title: label }} />
    {also ? <Guard roles={["admin", "support"]} permission={also}>{children}</Guard> : children}
  </Guard>;
}

export function OfficeLinks() {
  const router = useRouter();
  const { user, status } = useSession();
  const online = status === "verified";
  return <>{officeMenu.filter(({ permission, also }) =>
    canOpen(user, online, ["admin", "support"], permission)
    && (!also || canOpen(user, online, ["admin", "support"], also)),
  ).map(({ label, href }) => <Item key={label} title={label} onPress={() => router.push(href)} />)}</>;
}
