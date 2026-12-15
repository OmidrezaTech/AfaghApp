import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { fonts, useColors } from "@/design-system/theme";

const icons = {
  services: "grid-outline", blog: "book-outline", announcements: "megaphone-outline", more: "ellipsis-horizontal-outline",
} as const;

export default function PublicTabs() {
  const colors = useColors();
  return <Tabs screenOptions={({ route }) => ({
    tabBarIcon: ({ color, size }) => <Ionicons color={color} size={size} name={icons[route.name as keyof typeof icons] ?? "information-circle-outline"} />,
    tabBarActiveTintColor: colors.brand,
    tabBarInactiveTintColor: colors.muted,
    tabBarLabelStyle: { fontFamily: fonts.strong, fontSize: 11 },
    headerTitleStyle: { fontFamily: fonts.strong },
  })}>
    <Tabs.Screen name="services" options={{ title: "خدمات", headerShown: false }} />
    <Tabs.Screen name="blog" options={{ title: "وبلاگ", headerShown: false }} />
    <Tabs.Screen name="announcements" options={{ title: "اطلاعیه‌ها", headerTitle: "آفاق‌اپ" }} />
    <Tabs.Screen name="more" options={{ title: "بیشتر" }} />
    <Tabs.Screen name="about" options={{ href: null, title: "دربارهٔ آفاق‌اپ" }} />
    <Tabs.Screen name="contact" options={{ href: null, title: "تماس با ما" }} />
  </Tabs>;
}
