import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import type { ReactNode } from "react";
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type ViewStyle,
} from "react-native";
import { date } from "@/core/format";
import { fonts, persianInputStyle, persianTextAlignment, useColors } from "@/design-system/theme";

export type IconName = keyof typeof Ionicons.glyphMap;

export function BrandMark({ size = 52 }: { size?: number }) {
  return (
    <Image
      source={require("../../assets/logo.png")}
      contentFit="contain"
      accessible={false}
      style={{ width: size, height: size, borderRadius: size * 0.22 }}
    />
  );
}

export function Copy({ variant = "body", tone = "text", style, ...props }:
  TextProps & { variant?: "body" | "small" | "title" | "heading"; tone?: "text" | "muted" | "brand" | "danger" | "warning" | "onBrand" }) {
  const colors = useColors();
  return <Text {...props} style={[styles.copy, styles[variant], { color: colors[tone] }, style]} />;
}

export function Heading({ title, summary }: { title: string; summary?: string }) {
  return <View style={styles.group}>
    <Copy variant="title" accessibilityRole="header">{title}</Copy>
    {summary ? <Copy tone="muted">{summary}</Copy> : null}
  </View>;
}

export function Page({ children, refresh, refreshing = false, footer, contentStyle }: {
  children: ReactNode; refresh?: () => void; refreshing?: boolean; footer?: ReactNode; contentStyle?: ViewStyle;
}) {
  const colors = useColors();
  return <View style={[styles.screen, { backgroundColor: colors.background }]}>
    <ScrollView
      style={styles.screen}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, contentStyle]}
      refreshControl={refresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.brand]} /> : undefined}
    >
      {children}
    </ScrollView>
    {footer}
  </View>;
}

export function Panel({ children, accent = false, style }: { children: ReactNode; accent?: boolean; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  return <View style={[styles.panel, { backgroundColor: accent ? colors.alt : colors.surface, borderColor: colors.border }, style]}>{children}</View>;
}

export function Action({ label, onPress, icon, variant = "primary", disabled = false, pending = false }: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  pending?: boolean;
}) {
  const colors = useColors();
  const tone = variant === "primary" ? "onBrand" : variant === "danger" ? "danger" : "brand";
  const inactive = disabled || pending;
  return <Pressable
    accessibilityRole="button"
    accessibilityState={{ disabled: inactive, busy: pending }}
    disabled={inactive}
    onPress={() => {
      void Haptics.selectionAsync().catch(() => undefined);
      onPress();
    }}
    style={({ pressed }) => [styles.action, {
      backgroundColor: variant === "primary" ? colors.brand : colors.surface,
      borderColor: variant === "primary" ? colors.brand : colors.border,
      opacity: inactive ? 0.55 : pressed ? 0.72 : 1,
    }]}
  >
    {pending ? <ActivityIndicator color={colors[tone]} /> : icon ? <Ionicons color={colors[tone]} name={icon} size={20} /> : null}
    <Copy tone={tone} style={styles.actionLabel}>{label}</Copy>
  </Pressable>;
}

export function Item({ title, summary, meta, icon, onPress }: {
  title: string; summary?: string | null; meta?: string | null; icon?: IconName; onPress?: () => void;
}) {
  const colors = useColors();
  const body = <View style={styles.row}>
    {icon ? <View style={[styles.itemIcon, { backgroundColor: colors.alt }]}>
      <Ionicons color={colors.brand} name={icon} size={21} />
    </View> : null}
    <View style={styles.itemText}>
      <Copy variant="heading">{title}</Copy>
      {summary ? <Copy tone="muted" variant="small" numberOfLines={3}>{summary}</Copy> : null}
      {meta ? <Copy tone="brand" variant="small">{meta}</Copy> : null}
    </View>
    {onPress ? <Ionicons color={colors.muted} name="chevron-back" size={18} /> : null}
  </View>;
  if (!onPress) return <Panel>{body}</Panel>;
  return <Pressable
    accessibilityRole="button"
    onPress={onPress}
    style={({ pressed }) => [styles.panel, { backgroundColor: pressed ? colors.alt : colors.surface, borderColor: colors.border }]}
  >{body}</Pressable>;
}

export function Field({ label, displayLabel, ltr, style, ...props }: TextInputProps & { label: string; displayLabel?: string; ltr?: boolean }) {
  const colors = useColors();
  return <View style={styles.group}>
    <Copy variant="small" style={styles.fieldLabel}>{displayLabel ?? label}</Copy>
    <TextInput
      {...props}
      accessibilityLabel={label}
      placeholderTextColor={colors.muted}
      selectionColor={colors.brand}
      style={[
        styles.input,
        { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border },
        props.multiline && styles.multiline,
        ltr && styles.ltr,
        style,
      ]}
    />
  </View>;
}

export function SearchField({ label, value, onChangeText, placeholder }: {
  label: string; value: string; onChangeText: (value: string) => void; placeholder?: string;
}) {
  const colors = useColors();
  return <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <Ionicons name="search-outline" size={17} color={colors.muted} />
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder ?? label}
      placeholderTextColor={colors.placeholder} selectionColor={colors.brand} returnKeyType="search"
      style={[styles.searchInput, { color: colors.text }]} />
  </View>;
}

export function Notice({ message, warning = false }: { message: string; warning?: boolean }) {
  const colors = useColors();
  return <View style={[styles.notice, { backgroundColor: colors.alt }]}>
    <Ionicons name={warning ? "alert-circle-outline" : "information-circle-outline"} size={20} color={warning ? colors.warning : colors.brand} />
    <Copy accessibilityLiveRegion="polite" variant="small" tone={warning ? "warning" : "brand"} style={styles.itemText}>{message}</Copy>
  </View>;
}

export function SnapshotNote({ savedAt }: { savedAt: number }) {
  return <Notice message={"نسخه ذخیره‌شده · " + date(savedAt)} />;
}

export function State({ title, description, retry, icon = "information-circle-outline" }: {
  title: string; description?: string; retry?: () => void; icon?: IconName;
}) {
  const colors = useColors();
  return <Panel>
    <Ionicons name={icon} color={colors.brand} size={25} />
    <Copy variant="heading" accessibilityRole="header">{title}</Copy>
    {description ? <Copy tone="muted">{description}</Copy> : null}
    {retry ? <Action variant="secondary" label="تلاش دوباره" icon="refresh-outline" onPress={retry} /> : null}
  </Panel>;
}

export function Skeleton() {
  const colors = useColors();
  return <View accessible accessibilityLabel="در حال بارگذاری" accessibilityRole="progressbar" style={styles.group}>
    {[0, 1, 2].map((row) => <View key={row} style={[styles.skeletonBar, { backgroundColor: colors.skeleton }]} />)}
  </View>;
}

export function LoadState({ error, retry }: { error: Error | null; retry: () => void }) {
  if (!error) return <Skeleton />;
  return <State icon="cloud-offline-outline" title="دریافت اطلاعات ناموفق بود" description={error.message} retry={retry} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, direction: "rtl" },
  content: { direction: "rtl", flexGrow: 1, gap: 14, paddingHorizontal: 16, paddingTop: 24, paddingBottom: 24 },
  copy: { fontFamily: fonts.body, direction: "rtl", writingDirection: "rtl", textAlign: persianTextAlignment.start },
  body: { fontSize: 14, lineHeight: 25 },
  small: { fontSize: 12, lineHeight: 21 },
  title: { fontFamily: fonts.strong, fontSize: 22, lineHeight: 34 },
  heading: { fontFamily: fonts.strong, fontSize: 16, lineHeight: 26 },
  group: { direction: "rtl", gap: 6 },
  row: { direction: "rtl", flexDirection: "row", alignItems: "center", gap: 12 },
  itemText: { flex: 1 },
  itemIcon: { width: 43, height: 43, alignItems: "center", justifyContent: "center", borderRadius: 13 },
  panel: { direction: "rtl", padding: 16, borderRadius: 16, borderWidth: 1, gap: 8 },
  action: { direction: "rtl", paddingHorizontal: 14, paddingVertical: 9, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48, borderRadius: 11, borderWidth: 1 },
  actionLabel: { fontFamily: fonts.strong, textAlign: "center", flexShrink: 1 },
  fieldLabel: { fontFamily: fonts.strong },
  input: { ...persianInputStyle, fontFamily: fonts.body, paddingHorizontal: 14, paddingVertical: 9, minHeight: 48, borderRadius: 11, borderWidth: 1, fontSize: 15 },
  search: { direction: "rtl", flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 11, borderWidth: 1, paddingHorizontal: 12, minHeight: 46 },
  searchInput: { ...persianInputStyle, flex: 1, fontFamily: fonts.body, fontSize: 14, paddingVertical: 8, paddingHorizontal: 0 },
  multiline: { minHeight: 110, textAlignVertical: "top" },
  ltr: { direction: "ltr", writingDirection: "ltr", textAlign: "left" },
  notice: { direction: "rtl", flexDirection: "row", alignItems: "center", gap: 8, minHeight: 42, borderRadius: 12, padding: 10 },
  skeletonBar: { height: 61, borderRadius: 14 },
});
