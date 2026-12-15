import { Stack } from "expo-router";
import { Guard } from "@/auth/guard";
import { fonts } from "@/design-system/theme";

export default function SupportCenter() {
  return <Guard roles={["customer", "operator", "institute_manager"]}>
    <Stack screenOptions={{ headerTitleStyle: { fontFamily: fonts.strong } }}>
      <Stack.Screen name="index" options={{ title: "مرکز پشتیبانی" }} />
      <Stack.Screen name="[id]" options={{ title: "گفتگوی پشتیبانی" }} />
    </Stack>
  </Guard>;
}
