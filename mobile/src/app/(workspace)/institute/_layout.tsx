import { Stack } from "expo-router";
import { Guard } from "@/auth/guard";

export default function InstituteNav() {
  return <Guard roles={["institute_manager"]}><Stack screenOptions={{ headerShown: false }} /></Guard>;
}
