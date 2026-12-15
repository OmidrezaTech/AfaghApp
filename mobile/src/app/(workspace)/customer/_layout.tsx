import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Guard } from "@/auth/guard";
import { fonts, useColors } from "@/design-system/theme";

const icons = { index: "albums-outline", history: "time-outline", wallet: "wallet-outline", settings: "person-outline" } as const;

export default function CustomerTabs() {
  const colors = useColors();
  return <Guard roles={["customer"]}>
    <Tabs screenOptions={({ route }) => ({
      tabBarIcon: ({ color, size }) => <Ionicons color={color} size={size} name={icons[route.name as keyof typeof icons] ?? "information-circle-outline"} />,
      tabBarActiveTintColor: colors.brand,
      tabBarInactiveTintColor: colors.muted,
      tabBarLabelStyle: { fontFamily: fonts.strong, fontSize: 11 },
      headerTitleStyle: { fontFamily: fonts.strong },
    })}>
      <Tabs.Screen name="index" options={{ title: "درخواست‌ها" }} />
      <Tabs.Screen name="history" options={{ title: "تاریخچه" }} />
      <Tabs.Screen name="wallet" options={{ title: "کیف پول", headerShown: false }} />
      <Tabs.Screen name="settings" options={{ title: "حساب" }} />
      <Tabs.Screen name="orders/[id]" options={{ title: "جزئیات درخواست", href: null }} />
      <Tabs.Screen name="new" options={{ title: "درخواست جدید", href: null }} />
      <Tabs.Screen name="complaints" options={{ title: "شکایت‌ها", href: null }} />
      <Tabs.Screen name="vault" options={{ title: "بانک مدارک", href: null }} />
    </Tabs>
  </Guard>;
}
