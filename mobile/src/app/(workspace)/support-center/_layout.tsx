import { Stack } from "expo-router";
import { Guard } from "@/auth/guard";

export default function SupportCenter() {
  return <Guard roles={["customer","operator","institute_manager"]}><Stack screenOptions={{ headerShown: false }} /></Guard>;
}
