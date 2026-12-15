import { Stack } from "expo-router";
import { fonts } from "@/design-system/theme";

export default function AuthLayout() {
  return <Stack screenOptions={{ headerTitleStyle: { fontFamily: fonts.strong } }}>
    <Stack.Screen name="login" options={{ title: "حساب کاربری" }} />
    <Stack.Screen name="pending" options={{ title: "وضعیت حساب" }} />
  </Stack>;
}
