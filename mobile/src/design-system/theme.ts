import { DefaultTheme } from "expo-router/react-navigation";

const light = {
  background: "#F6F8FF",
  surface: "#FFFFFF",
  alt: "#EDF2FF",
  brand: "#2253D7",
  onBrand: "#FFFFFF",
  text: "#18243D",
  muted: "#52607D",
  placeholder: "#7F8DA6",
  border: "#DAE2F5",
  danger: "#A02932",
  warning: "#774C08",
  skeleton: "#E2E9F9",
};

export const fonts = { body: "Vazirmatn_400Regular", strong: "Vazirmatn_700Bold" };

// React Native 0.85's Android Text renderer treats left and right as paragraph start and end.
export const persianTextAlignment = { start: "left", end: "right" } as const;

// Android TextInput uses native gravity and needs a physical right edge.
export const persianInputStyle = { direction: "rtl", writingDirection: "rtl", textAlign: "right" } as const;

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
