import { Stack } from "expo-router";
import { Guard } from "@/auth/guard";
import { fonts } from "@/design-system/theme";

export default function OperatorNav() {
  return <Guard roles={["operator", "institute_manager"]}>
    <Stack screenOptions={{ headerTitleStyle: { fontFamily: fonts.strong } }}>
      <Stack.Screen name="index" options={{ title: "اپراتور" }} />
      <Stack.Screen name="jobs/index" options={{ title: "کارهای من" }} />
      <Stack.Screen name="jobs/[id]" options={{ title: "جزئیات کار" }} />
      <Stack.Screen name="complaints" options={{ title: "شکایت‌ها" }} />
      <Stack.Screen name="wallet" options={{ title: "کیف پول" }} />
    </Stack>
  </Guard>;
}
