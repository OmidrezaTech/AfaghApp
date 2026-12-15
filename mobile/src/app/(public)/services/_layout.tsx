import { Stack } from "expo-router";
import { fonts } from "@/design-system/theme";

export default function ServiceStack() {
  return <Stack screenOptions={{ headerTitleStyle: { fontFamily: fonts.strong } }}>
    <Stack.Screen name="index" options={{ title: "آفاق‌اپ" }} />
    <Stack.Screen name="[slug]" options={{ title: "جزئیات خدمت" }} />
  </Stack>;
}
