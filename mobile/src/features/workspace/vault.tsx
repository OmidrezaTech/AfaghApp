import { useState } from "react";
import { useSession } from "@/auth/session";
import { confirmAction } from "@/features/orders/screens";
import { PrivatePreview } from "./protected-image";
import { Action, Copy, Field, Heading, LoadState, Notice, Page, Panel, State } from "@/ui/native";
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
  const online = useSession((value) => value.status === "verified");
  const vault = useAccountResource<{ items: VaultItem[] }>("/api/vault", { enabled: online });
  const action = useOnlineAction();
  const [edit, setEdit] = useState<Edit | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  return <Page refresh={() => { if (online) void vault.refetch(); }} refreshing={vault.isRefetching}>
    <Heading title="بانک مدارک" />
    {!online ? <State title="بانک مدارک به اتصال نیاز دارد" icon="cloud-offline-outline" /> : <>
      {action.error ? <Notice message={action.error.message} warning /> : null}
      {edit ? <Panel>
        <Copy variant="heading">{edit.id ? "ویرایش یادداشت" : "یادداشت جدید"}</Copy>
        <Field label="عنوان" value={edit.label} onChangeText={(label) => setEdit({ ...edit, label })} maxLength={120} />
        <Field label="گروه" value={edit.groupName} onChangeText={(groupName) => setEdit({ ...edit, groupName })} maxLength={70} />
        <Field label="متن" value={edit.value} onChangeText={(value) => setEdit({ ...edit, value })} maxLength={4000} multiline />
        <Action label="ذخیرهٔ یادداشت" pending={action.isPending} disabled={!edit.label.trim() || !edit.value.trim()}
          onPress={() => action.mutate({
            path: "/api/vault" + (edit.id ? "/" + edit.id : ""),
            method: edit.id ? "PATCH" : "POST",
            body: { label: edit.label.trim(), value: edit.value.trim(), ...(edit.groupName.trim() ? { groupName: edit.groupName.trim() } : {}) },
          }, { onSuccess: () => setEdit(null) })} />
        <Action label="انصراف" variant="secondary" disabled={action.isPending} onPress={() => setEdit(null)} />
      </Panel> : <Action label="افزودن یادداشت" icon="add-outline" onPress={() => setEdit(empty)} />}
      {vault.data ? vault.data.value.items.length ? vault.data.value.items.map((row) => <Panel key={row.id}>
        <Copy variant="heading">{row.label}</Copy>
        <Copy variant="small" tone="muted">{row.groupName}</Copy>
        {row.kind === "info" ? <>
          {selected === row.id ? <Copy>{row.value}</Copy> : null}
          <Action label={selected === row.id ? "پنهان‌کردن متن" : "مشاهدهٔ متن"} variant="secondary"
            onPress={() => setSelected(selected === row.id ? null : row.id)} />
          <Action label="ویرایش یادداشت" variant="secondary" onPress={() => setEdit({ id: row.id, label: row.label, value: row.value, groupName: row.groupName })} />
          <Action label="حذف یادداشت" variant="danger" pending={action.isPending}
            onPress={() => confirmAction("حذف یادداشت", "این یادداشت از بانک مدارک حذف شود؟",
              () => action.mutate({ path: "/api/vault/" + row.id, method: "DELETE" }))} />
        </> : <>
          <Action label={selected === row.id ? "بستن پیش‌نمایش" : "پیش‌نمایش تصویر"} variant="secondary"
            onPress={() => setSelected(selected === row.id ? null : row.id)} />
          {selected === row.id ? <PrivatePreview id={row.id} resource="vault" /> : null}
        </>}
      </Panel>) : <State title="موردی در بانک مدارک نیست" />
        : <LoadState error={vault.error} retry={() => void vault.refetch()} />}
    </>}
  </Page>;
}
