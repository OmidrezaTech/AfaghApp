import { Stack } from "expo-router";
import { Guard } from "@/auth/guard";
import { fonts } from "@/design-system/theme";

export default function WorkspaceLayout() {
  return <Guard><Stack screenOptions={{ headerTitleStyle: { fontFamily: fonts.strong } }}>
    <Stack.Screen name="account" options={{ title: "حساب کاربری" }} />
    <Stack.Screen name="outbox" options={{ title: "صف ارسال" }} />
    <Stack.Screen name="customer" options={{ headerShown: false }} />
    <Stack.Screen name="profile" options={{ title: "پروفایل" }} />
    <Stack.Screen name="support-center" options={{ headerShown: false }} />
    <Stack.Screen name="operator" options={{ headerShown: false }} />
    <Stack.Screen name="institute" options={{ headerShown: false }} />
    <Stack.Screen name="office" options={{ headerShown: false }} />
  </Stack></Guard>;
}
