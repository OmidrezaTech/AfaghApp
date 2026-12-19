import { Stack } from "expo-router";
import { Guard } from "@/auth/guard";

export default function OfficeNav() {
  return <Guard roles={["admin","support"]}><Stack screenOptions={{ headerShown: false }} /></Guard>;
}
