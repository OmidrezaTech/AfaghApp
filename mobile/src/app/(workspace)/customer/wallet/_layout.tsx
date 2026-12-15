import { Stack } from "expo-router";
import { fonts } from "@/design-system/theme";

export default function WalletNav() {
  return <Stack screenOptions={{ headerTitleStyle: { fontFamily: fonts.strong } }}>
    <Stack.Screen name="index" options={{ title: "کیف پول" }} />
    <Stack.Screen name="charge" options={{ title: "کارت‌های واریز" }} />
  </Stack>;
}
