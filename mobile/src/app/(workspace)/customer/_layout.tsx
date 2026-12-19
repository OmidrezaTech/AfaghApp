import { Stack } from "expo-router";
import { Guard } from "@/auth/guard";

export default function CustomerNav() {
  return <Guard roles={["customer"]}><Stack screenOptions={{ headerShown: false }} /></Guard>;
}
