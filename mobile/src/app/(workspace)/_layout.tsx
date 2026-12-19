import { Stack, useGlobalSearchParams, usePathname } from "expo-router";
import { workspaceLogin } from "@/auth/continuation";
import { Guard } from "@/auth/guard";
import { WorkspaceChrome } from "@/features/workspace/chrome";

export default function WorkspaceLayout() {
  const pathname = usePathname();
  const params = useGlobalSearchParams<{ service?: string; item?: string }>();
  return <Guard login={workspaceLogin(pathname, params)}>
    <WorkspaceChrome><Stack screenOptions={{ headerShown: false }} /></WorkspaceChrome>
  </Guard>;
}
