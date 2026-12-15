import { useLocalSearchParams, useRouter } from "expo-router";
import { useDeferredValue, useState } from "react";
import { Switch } from "react-native";
import { useSession } from "@/auth/session";
import { date, iranianPhone, money, number, positiveId, searchText } from "@/core/format";
import { confirmAction } from "@/features/orders/screens";
import { PrivatePreview } from "@/features/workspace/protected-image";
import { useAccountResource, useOnlineAction } from "@/features/workspace/repository";
import { Action, Copy, Field, Heading, Item, LoadState, Notice, Page, Panel, State } from "@/ui/native";
import { Editor, type FieldSpec } from "./editor";

type Person = { id: number; fullName: string; phone: string; role: string; status: string };
const users = "/api/admin/users";
const staff = "/api/admin/staff";
const institutes = "/api/admin/institutes";
const roles: Record<string, string> = { admin: "مالک", support: "کارمند", customer: "مشتری", operator: "اپراتور", institute_manager: "مدیر مؤسسه" };
const states: Record<string, string> = { active: "فعال", pending: "در انتظار", rejected: "ردشده", suspended: "تعلیق‌شده" };

export function UsersAdmin() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(20);
  const search = useDeferredValue(query.trim());
  const result = useAccountResource<Person[]>(users + (search ? "?search=" + encodeURIComponent(search) : ""));
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    <Heading title="کاربران" />
    <Field label="نام یا شماره همراه" value={query} onChangeText={(text) => { setQuery(text); setLimit(20); }} />
    {result.data ? result.data.value.length ? result.data.value.slice(0, limit).map((person) => <Item key={person.id}
      title={person.fullName || person.phone} summary={person.phone} meta={(roles[person.role] ?? person.role) + " · " + (states[person.status] ?? person.status)}
      onPress={() => router.push({ pathname: "/office/admin/users/[id]", params: { id: String(person.id) } })} />) : <State title="کاربری پیدا نشد" />
      : <LoadState error={result.error} retry={() => void result.refetch()} />}
    {(result.data?.value.length ?? 0) > limit ? <Action label="موارد بیشتر" variant="secondary" onPress={() => setLimit((value) => value + 20)} /> : null}
  </Page>;
}

type PersonDetail = Person & { email: string | null; address: string; postalCode: string; nationalId: string | null; createdAt: string | null; walletBalance: number };
const userFields: FieldSpec[] = [
  { key: "fullName", label: "نام", required: true }, { key: "phone", label: "شماره همراه", required: true },
  { key: "email", label: "ایمیل" }, { key: "address", label: "نشانی" }, { key: "postalCode", label: "کد پستی" },
  { key: "nationalId", label: "کد ملی" },
];

export function UserAdminDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const personId = positiveId(id);
  const user = useSession((value) => value.user);
  const path = users + "/" + personId;
  const result = useAccountResource<PersonDetail>(path, { enabled: personId > 0 });
  const action = useOnlineAction();
  const [edit, setEdit] = useState(false);
  const row = result.data?.value;
  const allowed = !!row && (user?.role === "admin" || (row.role !== "support" && row.role !== "admin"));
  return <Page refresh={() => { if (personId) void result.refetch(); }} refreshing={result.isRefetching}>
    <Heading title={row?.fullName || "مشخصات کاربر"} summary={row ? (roles[row.role] ?? row.role) + " · " + (states[row.status] ?? row.status) : undefined} />
    {action.error ? <Notice message={action.error.message} warning /> : null}
    {row ? <>
      <Item title="شماره همراه" summary={row.phone} />
      {row.email ? <Item title="ایمیل" summary={row.email} /> : null}
      <Item title="عضویت" summary={date(row.createdAt)} />
      <Item title="کیف پول" meta={money(row.walletBalance)} />
      <Item title="بانک مدارک کاربر" icon="folder-outline" onPress={() => router.push({ pathname: "/office/admin/users/[id]/vault", params: { id: String(personId) } })} />
      {allowed ? <>
        {edit ? <Editor fields={userFields} initial={row} pending={action.isPending} cancel={() => setEdit(false)}
          submit={(body) => action.mutate({ path, method: "PATCH", body: { ...body, phone: iranianPhone(String(body.phone)) } }, { onSuccess: () => setEdit(false) })} />
          : <Action label="ویرایش اطلاعات حساب" variant="secondary" onPress={() => setEdit(true)} />}
        {row.id !== user?.id ? <Panel><Copy variant="heading">وضعیت حساب</Copy>
          {(["active", "suspended", "rejected"] as const).filter((value) => value !== row.status).map((value) => <Action
            key={value} label={states[value] ?? value} variant="secondary" disabled={action.isPending}
            onPress={() => confirmAction("تغییر وضعیت حساب", states[value] ?? value,
              () => action.mutate({ path: path + "/status", body: { status: value } }))} />)}
        </Panel> : null}
      </> : null}
    </> : personId ? <LoadState error={result.error} retry={() => void result.refetch()} /> : <State title="شناسهٔ کاربر معتبر نیست" />}
  </Page>;
}

type Vault = { user: { fullName: string }; items: { id: number; label: string; groupName: string; kind: string; value: string }[] };

export function UserAdminVault() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const personId = positiveId(id);
  const result = useAccountResource<Vault>("/api/admin/vault/" + personId, { enabled: personId > 0 });
  const [open, setOpen] = useState<number>();
  return <Page refresh={() => { if (personId) void result.refetch(); }} refreshing={result.isRefetching}>
    <Heading title="بانک مدارک کاربر" summary={result.data?.value.user.fullName} />
    {result.data ? result.data.value.items.length ? result.data.value.items.map((row) => <Panel key={row.id}>
      <Item title={row.label} summary={row.groupName} icon="folder-outline" />
      <Action label={open === row.id ? "بستن پیش‌نمایش" : "مشاهدهٔ مدرک"} variant="secondary"
        onPress={() => setOpen(open === row.id ? undefined : row.id)} />
      {open === row.id && row.kind === "info" ? <Copy>{row.value}</Copy> : null}
      {open === row.id && row.kind === "file" ? <PrivatePreview id={row.id} resource="vault" /> : null}
    </Panel>) : <State title="مدرکی ثبت نشده است" />
      : personId ? <LoadState error={result.error} retry={() => void result.refetch()} /> : <State title="شناسهٔ کاربر معتبر نیست" />}
  </Page>;
}

type Institute = { id: number; name: string; status: string; managerName: string | null; memberCount: number; description: string | null; capacity: number | null };
export function InstitutesAdmin() {
  const result = useAccountResource<Institute[]>(institutes);
  const action = useOnlineAction();
  const [edit, setEdit] = useState<Institute>();
  const [filter, setFilter] = useState("");
  const visible = result.data?.value.filter((row) => searchText(row.name).includes(searchText(filter)));
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    <Heading title="مؤسسه‌ها" />
    <Field label="جست‌وجوی نام مؤسسه" value={filter} onChangeText={setFilter} />
    {action.error ? <Notice warning message={action.error.message} /> : null}
    {edit ? <Editor key={edit.id} initial={edit} fields={[
      { key: "name", label: "نام", required: true }, { key: "description", label: "توضیح", kind: "long" },
      { key: "capacity", label: "ظرفیت", kind: "number" },
    ]} pending={action.isPending} cancel={() => setEdit(undefined)}
      submit={(body) => action.mutate({ path: institutes + "/" + edit.id, method: "PATCH", body }, { onSuccess: () => setEdit(undefined) })} /> : null}
    {visible ? visible.length ? visible.map((institute) => <Panel key={institute.id}>
      <Item title={institute.name} summary={institute.managerName} meta={number(institute.memberCount) + " عضو · " + (states[institute.status] ?? institute.status)} />
      <Action label="ویرایش مشخصات" variant="secondary" onPress={() => setEdit(institute)} disabled={action.isPending} />
      {(["active", "suspended", "rejected"] as const).filter((value) => value !== institute.status).map((value) => <Action key={value}
        label={states[value] ?? value} variant="secondary" disabled={action.isPending}
        onPress={() => confirmAction("تغییر وضعیت مؤسسه", states[value] ?? value,
          () => action.mutate({ path: institutes + "/" + institute.id + "/status", body: { status: value } }))} />)}
    </Panel>) : <State title="مؤسسه‌ای پیدا نشد" /> : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Page>;
}

type Employee = Person & { permissions: Record<string, boolean> | null; permissionCount: number };
type Permissions = { groups: { key: string; label: string; items: { key: string; label: string }[] }[] };

function EditPermissions({ employee, done }: { employee: Employee; done: () => void }) {
  const actor = useSession((value) => value.user);
  const catalog = useAccountResource<Permissions>(staff + "/permissions-catalog");
  const action = useOnlineAction();
  const [draft, setDraft] = useState(employee.permissions ?? {});
  return <Panel>
    <Copy variant="heading">دسترسی‌های {employee.fullName}</Copy>
    {catalog.data ? catalog.data.value.groups.map((group) => <Panel key={group.key}>
      <Copy>{group.label}</Copy>
      {group.items.map(({ key, label }) => <Panel key={key}>
        <Copy>{label}</Copy>
        <Switch accessibilityLabel={label} value={draft[key] === true}
          disabled={action.isPending || (actor?.role !== "admin" && actor?.permissions[key] !== true)}
          onValueChange={(value) => setDraft((current) => ({ ...current, [key]: value }))} />
      </Panel>)}
    </Panel>) : <LoadState error={catalog.error} retry={() => void catalog.refetch()} />}
    {action.error ? <Notice message={action.error.message} warning /> : null}
    <Action label="ذخیرهٔ دسترسی‌ها" pending={action.isPending} disabled={!catalog.data} onPress={() => confirmAction("تغییر دسترسی", employee.fullName,
      () => action.mutate({ path: staff + "/" + employee.id + "/permissions", body: { permissions: draft } }, { onSuccess: done }))} />
    <Action label="انصراف" variant="secondary" onPress={done} />
  </Panel>;
}

export function StaffAdmin() {
  const result = useAccountResource<Employee[]>(staff);
  const actor = useSession((value) => value.user);
  const action = useOnlineAction();
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<Employee>();
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    <Heading title="کارمندان و مالکان" />
    {action.error ? <Notice message={action.error.message} warning /> : null}
    {adding ? <Editor fields={[{ key: "fullName", label: "نام کامل", required: true }, { key: "phone", label: "شماره همراه", required: true }]}
      pending={action.isPending} cancel={() => setAdding(false)}
      submit={(body) => action.mutate({ path: staff, body: { ...body, phone: iranianPhone(String(body.phone)), role: "support" } },
        { onSuccess: () => setAdding(false) })} /> : <Action icon="person-add-outline" label="ایجاد حساب کارمند" onPress={() => setAdding(true)} />}
    {selected ? <EditPermissions key={selected.id} employee={selected} done={() => setSelected(undefined)} /> : null}
    {result.data ? result.data.value.map((row) => <Panel key={row.id}>
      <Item title={row.fullName || row.phone} summary={row.phone} meta={(roles[row.role] ?? row.role) + " · " + (states[row.status] ?? row.status)} />
      {row.role === "support" && row.id !== actor?.id ? <Action label="ویرایش دسترسی‌ها" variant="secondary" onPress={() => setSelected(row)} /> : null}
    </Panel>) : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Page>;
}
