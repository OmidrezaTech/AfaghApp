import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter, type Href } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Alert, Keyboard, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import type { Person } from "@/auth/access";
import { signOut, useSession } from "@/auth/session";
import { positiveId, searchText } from "@/core/format";
import { fonts, useColors } from "@/design-system/theme";
import { useOrder } from "@/features/orders/repository";
import { BrandMark, Copy, SearchField, type IconName } from "@/ui/native";
import { dockSelection, workspaceDock, workspaceHeader, workspaceMenu, type WorkspaceLink } from "./navigation";

function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const colors = useColors();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}>
    <Ionicons name={icon} size={19} color={colors.muted} />
  </Pressable>;
}

export function WorkspaceChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  const { user, status } = useSession();
  const [drawer, setDrawer] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const orderId = positiveId(/^\/(?:customer\/orders|operator\/jobs|institute\/orders)\/(\d+)$/.exec(pathname)?.[1]);
  const order = useOrder(orderId);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  if (!user) return children;
  const office = user.role === "admin" || user.role === "support";
  const links = workspaceDock(user.role);
  const active = dockSelection(pathname, user);
  const { title, back } = workspaceHeader(pathname, user.role);
  const headerTitle = order.data?.value.title ?? title;

  function navigate(href: Href) {
    setDrawer(false);
    if (href !== pathname) router.replace(href);
  }

  return <SafeAreaView style={[styles.shell, { backgroundColor: colors.background }]} edges={["top", "left", "right"]}>
    <View style={[styles.topbar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.topRight}>
        {back ? <IconButton icon="chevron-forward-outline" label="بازگشت" onPress={() => {
          if (router.canGoBack()) router.back();
          else navigate(back);
        }} /> : office ? <IconButton icon="menu-outline" label="باز کردن منوی مدیریت" onPress={() => setDrawer(true)} /> : null}
        <BrandMark size={34} />
        <View style={styles.titleBox}>
          <Copy variant="small" tone="muted" style={styles.eyebrow}>آفاق‌اپ</Copy>
          <Copy variant="heading" numberOfLines={1} accessibilityRole="header">{headerTitle}</Copy>
        </View>
      </View>
      {office && back ? <IconButton icon="menu-outline" label="باز کردن منوی مدیریت" onPress={() => setDrawer(true)} /> : null}
      {!office && !back ? <IconButton icon="cloud-upload-outline" label="صف ارسال" onPress={() => router.push("/outbox")} /> : null}
    </View>
    <View style={styles.body}>{children}</View>
    {links.length > 0 && !keyboard ? <View style={[styles.dockArea, { paddingBottom: Math.max(bottom, 10) }]}>
      <View style={[styles.dock, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {links.map(({ href, label, icon }) => {
          const selected = href === active;
          return <Pressable key={String(href)} accessibilityRole="tab" accessibilityState={{ selected }}
            onPress={() => navigate(href)} style={[styles.dockLink, selected && { backgroundColor: colors.alt }]}>
            <Ionicons name={icon} size={21} color={selected ? colors.brand : colors.muted} />
            <Copy variant="small" tone={selected ? "brand" : "muted"} style={[styles.dockLabel, selected && styles.selected]} numberOfLines={1}>
              {label}
            </Copy>
          </Pressable>;
        })}
      </View>
    </View> : <View style={{ height: keyboard ? 0 : bottom }} />}
    {drawer ? <OfficeDrawer user={user} online={status === "verified"} path={pathname} onClose={() => setDrawer(false)} onNavigate={navigate} /> : null}
  </SafeAreaView>;
}

function DrawerRow({ link, current, onPress }: { link: WorkspaceLink; current: boolean; onPress: () => void }) {
  const colors = useColors();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: current }} onPress={onPress}
    style={[styles.drawerRow, current && { backgroundColor: colors.alt }]}>
    <Ionicons name={link.icon} size={18} color={current ? colors.brand : colors.muted} />
    <Copy tone={current ? "brand" : "text"} style={styles.drawerLabel}>{link.label}</Copy>
    {current ? <View style={[styles.dot, { backgroundColor: colors.brand }]} /> : null}
  </Pressable>;
}

function OfficeDrawer({ user, online, path, onClose, onNavigate }: {
  user: Person; online: boolean; path: string; onClose: () => void; onNavigate: (href: Href) => void;
}) {
  const colors = useColors();
  const [filter, setFilter] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const query = searchText(filter);
  const menu = workspaceMenu(user, online);
  const router = useRouter();
  const entries = menu.flatMap((entry): typeof menu => {
    if ("links" in entry) {
      const links = searchText(entry.label).includes(query) ? entry.links : entry.links.filter((link) => searchText(link.label).includes(query));
      return links.length ? [{ ...entry, links }] : [];
    }
    return searchText(entry.label).includes(query) ? [entry] : [];
  });

  return <Modal transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
    <View style={styles.overlay}>
      <Pressable accessibilityRole="button" accessibilityLabel="بستن منوی مدیریت" onPress={onClose} style={StyleSheet.absoluteFill} />
      <SafeAreaView accessibilityViewIsModal style={[styles.drawer, { backgroundColor: colors.surface }]}>
        <View style={[styles.drawerTop, { borderColor: colors.border }]}>
          <Copy variant="heading">منوی مدیریت</Copy>
          <IconButton icon="close-outline" label="بستن منو" onPress={onClose} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.drawerContent}>
          <View style={styles.drawerBrand}>
            <BrandMark size={40} />
            <View><Copy variant="heading">آفاق‌اپ</Copy><Copy variant="small" tone="muted">{user.role === "admin" ? "مدیریت آفاق" : "پنل کارمندان"}</Copy></View>
          </View>
          <SearchField label="جست‌وجوی بخش‌ها" value={filter} onChangeText={setFilter} placeholder="جست‌وجوی بخش‌ها..." />
          {entries.length === 0 ? <Copy tone="muted">بخشی پیدا نشد.</Copy> : entries.map((entry) => {
            if (!("links" in entry)) return <DrawerRow key={entry.label} link={entry} current={path === entry.href} onPress={() => onNavigate(entry.href)} />;
            const opened = query !== "" || expanded === entry.label;
            return <View key={entry.label}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: opened }} style={styles.drawerRow}
                onPress={() => setExpanded(opened ? null : entry.label)}>
                <Ionicons name={entry.icon} size={18} color={colors.muted} />
                <Copy tone="muted" style={styles.drawerLabel}>{entry.label}</Copy>
                <Ionicons name={opened ? "chevron-up" : "chevron-down"} size={15} color={colors.muted} />
              </Pressable>
              {opened ? <View style={styles.childRows}>{entry.links.map((link) =>
                <DrawerRow key={link.label} link={link} current={path === link.href} onPress={() => onNavigate(link.href)} />)}</View> : null}
            </View>;
          })}
        </ScrollView>
        <View style={[styles.drawerFooter, { borderColor: colors.border }]}>
          <DrawerRow link={{ href: "/profile", label: user.fullName || "پروفایل و تنظیمات حساب", icon: "person-circle-outline" }}
            current={path === "/profile"} onPress={() => onNavigate("/profile")} />
          <View style={styles.footerLinks}>
            <Pressable accessibilityRole="button" style={styles.footerLink} onPress={() => Alert.alert("خروج از حساب", "برای ورود دوباره به کد پیامک نیاز دارید.", [
              { text: "بازگشت", style: "cancel" },
              { text: "خروج", style: "destructive", onPress: () => void signOut().then(() => { onClose(); router.replace("/login"); })
                .catch(() => Alert.alert("خروج از حساب انجام نشد")) },
            ])}><Copy variant="small" tone="muted">خروج از حساب</Copy></Pressable>
          </View>
        </View>
      </SafeAreaView>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  shell: { flex: 1, direction: "rtl" },
  body: { flex: 1, direction: "rtl" },
  topbar: { direction: "rtl", flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderBottomWidth: 1, minHeight: 72, paddingHorizontal: 12 },
  topRight: { direction: "rtl", flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  eyebrow: { lineHeight: 17 },
  titleBox: { flexShrink: 1 },
  iconButton: { width: 44, height: 48, alignItems: "center", justifyContent: "center" },
  dockArea: { paddingHorizontal: 12, paddingTop: 6 },
  dock: { direction: "rtl", flexDirection: "row", borderWidth: 1, minHeight: 67, borderRadius: 23, padding: 4, elevation: 5, maxWidth: 560, width: "100%", alignSelf: "center" },
  dockLink: { flex: 1, gap: 3, minHeight: 55, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  dockLabel: { textAlign: "center", fontSize: 10, lineHeight: 17 },
  selected: { fontFamily: fonts.strong },
  overlay: { flex: 1, backgroundColor: "#18243D70", direction: "rtl", flexDirection: "row" },
  drawer: { direction: "rtl", width: "82%", maxWidth: 360, height: "100%", elevation: 10 },
  drawerTop: { direction: "rtl", minHeight: 76, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, borderBottomWidth: 1 },
  drawerContent: { paddingHorizontal: 14, paddingVertical: 20, gap: 6 },
  drawerBrand: { direction: "rtl", flexDirection: "row", gap: 10, alignItems: "center", paddingHorizontal: 10, marginBottom: 15 },
  drawerRow: { direction: "rtl", flexDirection: "row", alignItems: "center", minHeight: 48, gap: 11, paddingHorizontal: 12, borderRadius: 12 },
  drawerLabel: { flex: 1, fontFamily: fonts.strong },
  childRows: { paddingStart: 20 },
  dot: { height: 6, width: 6, borderRadius: 3 },
  drawerFooter: { paddingHorizontal: 14, paddingTop: 10, borderTopWidth: 1 },
  footerLinks: { direction: "rtl", flexDirection: "row", justifyContent: "space-between" },
  footerLink: { minHeight: 44, justifyContent: "center", paddingHorizontal: 6 },
});
