import { Stack } from "expo-router";
import { Guard } from "@/auth/guard";
import { fonts } from "@/design-system/theme";

export default function InstituteNav() {
  return <Guard roles={["institute_manager"]}>
    <Stack screenOptions={{ headerTitleStyle: { fontFamily: fonts.strong } }}>
      <Stack.Screen name="index" options={{ title: "مؤسسه" }} />
      <Stack.Screen name="team" options={{ title: "تیم" }} />
      <Stack.Screen name="orders/[id]" options={{ title: "جزئیات کار" }} />
      <Stack.Screen name="complaints" options={{ title: "شکایت‌ها" }} />
    </Stack>
  </Guard>;
}
