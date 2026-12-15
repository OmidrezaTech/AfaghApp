import { DefaultTheme } from "expo-router/react-navigation";

const light = {
  background: "#F6F8FF",
  surface: "#FFFFFF",
  alt: "#EDF2FF",
  brand: "#2253D7",
  onBrand: "#FFFFFF",
  text: "#18243D",
  muted: "#52607D",
  border: "#DAE2F5",
  danger: "#A02932",
  warning: "#774C08",
  skeleton: "#E2E9F9",
};

export const fonts = { body: "Vazirmatn_400Regular", strong: "Vazirmatn_700Bold" };

export function useColors() {
  return light;
}

export function useNavigationTheme() {
  const colors = useColors();
  return {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      primary: colors.brand,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.danger,
    },
  };
}
