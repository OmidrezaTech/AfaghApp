import { Stack } from "expo-router";
import { fonts } from "@/design-system/theme";

export default function BlogStack() {
  return <Stack screenOptions={{ headerTitleStyle: { fontFamily: fonts.strong } }}>
    <Stack.Screen name="index" options={{ title: "وبلاگ" }} />
    <Stack.Screen name="[slug]" options={{ title: "مقاله" }} />
    <Stack.Screen name="category/[slug]" options={{ title: "دسته‌بندی" }} />
  </Stack>;
}
