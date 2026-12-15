import { useRouter } from "expo-router";
import { Action, Page, State } from "@/ui/native";

export default function NotFound() {
  const router = useRouter();
  return <Page>
    <State title="صفحه پیدا نشد" />
    <Action label="نمایش خدمات" onPress={() => router.replace("/services")} />
  </Page>;
}
