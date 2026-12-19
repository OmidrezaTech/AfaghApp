import "react-native-url-polyfill/auto";
import { Vazirmatn_400Regular } from "@expo-google-fonts/vazirmatn/400Regular";
import { Vazirmatn_700Bold } from "@expo-google-fonts/vazirmatn/700Bold";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { ThemeProvider } from "expo-router/react-navigation";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSession } from "@/auth/session";
import { fonts, useNavigationTheme } from "@/design-system/theme";
import { beginLifecycle, connectRealtime } from "@/sync/runtime";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function AppLayout() {
  const [loaded, fontError] = useFonts({ Vazirmatn_400Regular, Vazirmatn_700Bold });
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, gcTime: 5 * 60_000, retry: false } },
  }));
  const status = useSession((state) => state.status);
  const scope = useSession((state) => state.scope);
  const active = useSession((state) => state.user?.status === "active");
  const theme = useNavigationTheme();

  useEffect(() => beginLifecycle(client), [client]);
  useEffect(() => {
    if (status === "verified" && scope) return connectRealtime(client, scope);
  }, [client, scope, status]);
  useEffect(() => {
    if (loaded || fontError) void SplashScreen.hideAsync().catch(() => undefined);
  }, [loaded, fontError]);

  if (!loaded && !fontError) return null;
  return <GestureHandlerRootView style={styles.root}>
    <QueryClientProvider client={client}>
      <ThemeProvider value={theme}>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerTitleStyle: { fontFamily: fonts.strong }, headerBackButtonDisplayMode: "minimal" }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Protected guard={status === "loading" || active}>
            <Stack.Screen name="(workspace)" options={{ headerShown: false }} />
          </Stack.Protected>
        </Stack>
      </ThemeProvider>
    </QueryClientProvider>
  </GestureHandlerRootView>;
}

const styles = StyleSheet.create({ root: { flex: 1, direction: "rtl" } });
