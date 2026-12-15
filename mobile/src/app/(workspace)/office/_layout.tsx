import { Stack } from "expo-router";
import { Guard } from "@/auth/guard";
import { fonts } from "@/design-system/theme";

export default function OfficeNav() {
  return <Guard roles={["admin", "support"]}>
    <Stack screenOptions={{ headerTitleStyle: { fontFamily: fonts.strong } }}>
      <Stack.Screen name="admin/index" options={{ title: "داشبورد مدیریت" }} />
      <Stack.Screen name="support/index" options={{ title: "صف پشتیبانی" }} />
      <Stack.Screen name="support/[id]" options={{ title: "گفتگوی پشتیبانی" }} />
    </Stack>
  </Guard>;
}
