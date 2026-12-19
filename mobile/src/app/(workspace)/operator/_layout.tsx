import { Stack } from "expo-router";
import { Guard } from "@/auth/guard";

export default function OperatorNav() {
  return <Guard roles={["operator","institute_manager"]}><Stack screenOptions={{ headerShown: false }} /></Guard>;
}
