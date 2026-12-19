import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSession } from "@/auth/session";
import { number, searchText } from "@/core/format";
import { fonts, useColors } from "@/design-system/theme";
import { confirmAction } from "@/features/orders/screens";
import { PrivatePreview } from "./protected-image";
import { Action, Copy, Field, LoadState, Notice, Page, Panel, SearchField, State } from "@/ui/native";
import { useAccountResource, useOnlineAction } from "./repository";

type VaultItem = {
  id: number;
  groupName: string;
  label: string;
  value: string;
  kind: "info" | "file";
};
type Edit = Pick<VaultItem, "label" | "groupName" | "value"> & { id?: number };
const empty: Edit = { label: "", groupName: "", value: "" };

export default function VaultScreen() {
  const colors = useColors();
  const online = useSession((value) => value.status === "verified");
  const vault = useAccountResource<{ items: VaultItem[] }>("/api/vault", { enabled: online });
  const action = useOnlineAction();
  const [edit, setEdit] = useState<Edit | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [tab, setTab] = useState<VaultItem["kind"]>("info");
  const [search, setSearch] = useState("");
  const allItems = vault.data?.value.items ?? [];
  const groups = new Map<string, VaultItem[]>();
  const query = searchText(search);
  for (const row of allItems) {
    if (row.kind !== tab || !searchText(`${row.label} ${row.groupName}`).includes(query)) continue;
    const name = row.groupName || "بدون گروه";
    const group = groups.get(name) ?? [];
    group.push(row);
    groups.set(name, group);
  }
  return <Page refresh={() => { if (online) void vault.refetch(); }} refreshing={vault.isRefetching}>
    {!online ? <State title="بانک مدارک به اتصال نیاز دارد" icon="cloud-offline-outline" /> : <>
      <View style={[styles.tabs, { backgroundColor: colors.alt, borderColor: colors.border }]}>
        {(["info", "file"] as const).map((kind) => <Pressable key={kind} accessibilityRole="tab" accessibilityState={{ selected: tab === kind }}
          style={[styles.tab, kind === tab && { backgroundColor: colors.surface }]} onPress={() => { setTab(kind); setSearch(""); setSelected(null); }}>
          <Copy tone={kind === tab ? "brand" : "muted"} style={styles.bold}>{kind === "info" ? "متن‌های مهم" : "فایل‌های مهم"} ({number(allItems.filter((row) => row.kind === kind).length)})</Copy>
        </Pressable>)}
      </View>
      <Copy tone="muted">{tab === "info" ? "متن‌های ثابت شما با عنوان و گروه دلخواه نگهداری می‌شوند." : "فایل‌های ذخیره‌شده در حساب شما."}</Copy>
      <Panel><SearchField label={tab === "info" ? "جستجو در متن‌های مهم" : "جستجو در فایل‌های مهم"} value={search} onChangeText={setSearch} /></Panel>
      {action.error ? <Notice message={action.error.message} warning /> : null}
      {vault.data ? groups.size ? Array.from(groups, ([name, rows]) => <Panel key={name} style={styles.group}>
        <View style={[styles.groupTitle, { backgroundColor: colors.alt }]}>
          <Copy style={[styles.bold, styles.fill]}>{name}</Copy><Copy variant="small" tone="muted">{number(rows.length)} قلم</Copy>
        </View>
        {rows.map((row) => <View key={row.id} style={[styles.entry, { borderColor: colors.border }]}>
          <View style={styles.row}>
            <Ionicons name={row.kind === "info" ? "create-outline" : "document-outline"} size={19} color={colors.muted} />
            <Copy variant="heading" style={styles.fill}>{row.label}</Copy>
            {row.kind === "info" ? <Pressable accessibilityRole="button" accessibilityLabel={`ویرایش ${row.label}`} style={styles.iconButton}
              onPress={() => setEdit({ id: row.id, label: row.label, value: row.value, groupName: row.groupName })}>
              <Ionicons name="create-outline" size={17} color={colors.brand} />
            </Pressable> : null}
          </View>
        {row.kind === "info" ? <>
          {selected === row.id ? <Copy>{row.value}</Copy> : null}
          <Action label={selected === row.id ? "پنهان‌کردن متن" : "مشاهدهٔ متن"} variant="secondary"
            onPress={() => setSelected(selected === row.id ? null : row.id)} />
          <Action label="حذف یادداشت" variant="danger" pending={action.isPending}
            onPress={() => confirmAction("حذف یادداشت", "این یادداشت از بانک مدارک حذف شود؟",
              () => action.mutate({ path: "/api/vault/" + row.id, method: "DELETE" }))} />
        </> : <>
          <Action label={selected === row.id ? "بستن پیش‌نمایش" : "پیش‌نمایش تصویر"} variant="secondary"
            onPress={() => setSelected(selected === row.id ? null : row.id)} />
          {selected === row.id ? <PrivatePreview id={row.id} resource="vault" /> : null}
        </>}
      </View>)}
      </Panel>) : <State title={query ? "موردی پیدا نشد" : "موردی در بانک مدارک نیست"} />
        : <LoadState error={vault.error} retry={() => void vault.refetch()} />}
      {tab === "info" ? edit ? <Panel>
        <Copy variant="heading">{edit.id ? "ویرایش متن مهم" : "افزودن متن مهم"}</Copy>
        <Field label="گروه" value={edit.groupName} onChangeText={(groupName) => setEdit({ ...edit, groupName })} maxLength={70} />
        <Field label="عنوان" value={edit.label} onChangeText={(label) => setEdit({ ...edit, label })} maxLength={120} />
        <Field label="مقدار" value={edit.value} onChangeText={(value) => setEdit({ ...edit, value })} maxLength={4000} multiline />
        <Action label="ذخیرهٔ یادداشت" pending={action.isPending} disabled={!edit.label.trim() || !edit.value.trim()}
          onPress={() => action.mutate({
            path: "/api/vault" + (edit.id ? "/" + edit.id : ""),
            method: edit.id ? "PATCH" : "POST",
            body: { label: edit.label.trim(), value: edit.value.trim(), ...(edit.groupName.trim() ? { groupName: edit.groupName.trim() } : {}) },
          }, { onSuccess: () => setEdit(null) })} />
        <Action label="انصراف" variant="secondary" disabled={action.isPending} onPress={() => setEdit(null)} />
      </Panel> : <Action label="افزودن متن مهم" icon="add-outline" onPress={() => setEdit(empty)} /> : null}
    </>}
  </Page>;
}

const styles = StyleSheet.create({
  tabs: { direction: "rtl", flexDirection: "row", gap: 4, padding: 4, borderWidth: 1, borderRadius: 12 },
  tab: { flex: 1, minHeight: 44, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  bold: { fontFamily: fonts.strong },
  fill: { flex: 1 },
  row: { direction: "rtl", flexDirection: "row", alignItems: "center", gap: 9 },
  group: { overflow: "hidden", padding: 0, gap: 0 },
  groupTitle: { direction: "rtl", flexDirection: "row", alignItems: "center", gap: 8, padding: 12 },
  entry: { padding: 13, borderTopWidth: 1, gap: 8 },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
