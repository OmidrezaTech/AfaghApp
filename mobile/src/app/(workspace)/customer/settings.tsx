import { useRouter } from "expo-router";
import { Item, Page } from "@/ui/native";

export default function CustomerSettings() {
  const router = useRouter();
  return <Page>
    <Item title="پروفایل" icon="person-outline" onPress={() => router.push("/profile")} />
    <Item title="شکایت‌ها" icon="flag-outline" onPress={() => router.push("/customer/complaints")} />
    <Item title="بانک مدارک" icon="document-text-outline" onPress={() => router.push("/customer/vault")} />
    <Item title="مرکز پشتیبانی" icon="headset-outline" onPress={() => router.push("/support-center")} />
    <Item title="حساب و خروج" icon="settings-outline" onPress={() => router.push("/account")} />
  </Page>;
}
