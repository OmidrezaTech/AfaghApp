import { Redirect } from "expo-router";
import { afterLogin } from "@/auth/continuation";
import { useSession } from "@/auth/session";
import { Page, Skeleton } from "@/ui/native";

export default function Index() {
  const { status, user } = useSession();
  if (status === "loading") return <Page><Skeleton /></Page>;
  return <Redirect href={user ? afterLogin(user, {}) : "/login"} />;
}
