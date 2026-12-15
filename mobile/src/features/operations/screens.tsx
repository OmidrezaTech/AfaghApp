import { useRouter } from "expo-router";
import { useState } from "react";
import { useSession } from "@/auth/session";
import { OfficeLinks } from "@/features/office/layout";
import { date, money, number } from "@/core/format";
import { type Order } from "@/features/orders/contracts";
import { useOrdersList } from "@/features/orders/repository";
import { OrderRows, confirmAction } from "@/features/orders/screens";
import { useAccountResource, useOnlineAction } from "@/features/workspace/repository";
import { TeamTools } from "@/features/workspace/institute";
import { Action, Copy, Field, Heading, Item, LoadState, Notice, Page, Panel, State } from "@/ui/native";

export function OperatorScreen() {
  const router = useRouter();
  const available = useAccountResource<Order[]>("/api/orders/available");
  const profile = useAccountResource<{ isOnline: boolean }>("/api/users/me");
  const action = useOnlineAction();
  return <Page refresh={() => { void available.refetch(); void profile.refetch(); }} refreshing={available.isRefetching}>
    <Heading title="میز کار اپراتور" />
    {profile.data ? <Panel><Copy variant="heading">{profile.data.value.isOnline ? "آمادهٔ دریافت کار" : "دریافت کار متوقف است"}</Copy>
      <Action label={profile.data.value.isOnline ? "توقف دریافت کار" : "شروع دریافت کار"} variant="secondary" pending={action.isPending}
        onPress={() => action.mutate({ path: "/api/users/me/online", body: { online: !profile.data?.value.isOnline } })} />
    </Panel> : null}
    <Item title="کارهای من" icon="briefcase-outline" onPress={() => router.push("/operator/jobs")} />
    <Item title="کیف پول" icon="wallet-outline" onPress={() => router.push("/operator/wallet")} />
    <Item title="شکایت‌ها" icon="flag-outline" onPress={() => router.push("/operator/complaints")} />
    {action.error ? <Notice message={action.error.message} warning /> : null}
    <Copy variant="heading">درخواست‌های قابل پذیرش</Copy>
    {!available.data ? <LoadState error={available.error} retry={() => void available.refetch()} />
      : available.data.value.length ? available.data.value.map((row) => <Panel key={row.id}>
        <Copy variant="heading">{row.title}</Copy>
        {row.description ? <Copy>{row.description}</Copy> : null}
        <Action label="پذیرش درخواست" pending={action.isPending} onPress={() => confirmAction("پذیرش درخواست", row.title,
          () => action.mutate({ path: "/api/orders/" + row.id + "/accept", body: { accept: true } }, {
            onSuccess: () => router.push({ pathname: "/operator/jobs/[id]", params: { id: String(row.id) } }),
          }))} />
        <Action label="رد درخواست" variant="secondary" disabled={action.isPending} onPress={() => confirmAction("رد درخواست", row.title,
          () => action.mutate({ path: "/api/orders/" + row.id + "/accept", body: { accept: false } }))} />
      </Panel>) : <State title="درخواستی برای پذیرش وجود ندارد" />}
  </Page>;
}

export function OperatorJobsScreen() {
  const router = useRouter();
  const list = useOrdersList();
  return <Page refresh={() => void list.refetch()} refreshing={list.isRefetching}>
    <Heading title="کارهای من" />
    {list.data ? <OrderRows orders={list.data.value} onSelect={(id) => router.push({ pathname: "/operator/jobs/[id]", params: { id: String(id) } })} />
      : <LoadState error={list.error} retry={() => void list.refetch()} />}
  </Page>;
}

export function InstituteScreen() {
  const router = useRouter();
  const list = useAccountResource<Order[]>("/api/orders/institute");
  return <Page refresh={() => void list.refetch()} refreshing={list.isRefetching}>
    <Heading title="پنل مؤسسه" />
    <Item title="اعضای مؤسسه" icon="people-outline" onPress={() => router.push("/institute/team")} />
    <Item title="دریافت کار" icon="briefcase-outline" onPress={() => router.push("/operator")} />
    <Item title="پرونده‌های شکایت" icon="flag-outline" onPress={() => router.push("/institute/complaints")} />
    <Copy variant="heading">سفارش‌های مؤسسه</Copy>
    {list.data ? <OrderRows orders={list.data.value} onSelect={(id) => router.push({ pathname: "/institute/orders/[id]", params: { id: String(id) } })} />
      : <LoadState error={list.error} retry={() => void list.refetch()} />}
  </Page>;
}

type Member = { id: number; fullName: string; phone: string };

export function TeamScreen() {
  const team = useAccountResource<Member[]>("/api/users/team");
  return <Page refresh={() => void team.refetch()} refreshing={team.isRefetching}>
    <Heading title="اعضای مؤسسه" />
    {team.data ? <TeamTools members={team.data.value} />
      : <LoadState error={team.error} retry={() => void team.refetch()} />}
  </Page>;
}

type Dashboard = {
  users: { total: number; customers: number; activeOperators: number; institutes: number };
  orders: { active: number; completed: number };
  alerts: { openTickets: number; openComplaints: number };
  money: { escrow: number; commission: number; pendingSettlements: number };
};

export function AdminDashboard() {
  const result = useAccountResource<Dashboard>("/api/admin/dashboard");
  const router = useRouter();
  const user = useSession((value) => value.user);
  const stats = result.data?.value;
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    <Heading title="داشبورد مدیریت" />
    {stats ? <>
      <Item title="کاربران ثبت‌شده" meta={number(stats.users.total)} icon="people-outline" />
      <Item title="اپراتورهای فعال" meta={number(stats.users.activeOperators)} icon="briefcase-outline" />
      <Item title="مؤسسه‌ها" meta={number(stats.users.institutes)} icon="business-outline" />
      <Item title="سفارش‌های فعال" meta={number(stats.orders.active)} icon="receipt-outline" />
      <Item title="سفارش‌های کامل‌شده" meta={number(stats.orders.completed)} icon="checkmark-done-outline" />
      <Item title="صندوق امانی" meta={money(stats.money.escrow)} icon="wallet-outline" />
      <Item title="شکایت‌های باز" meta={number(stats.alerts.openComplaints)} icon="flag-outline" />
    </> : <LoadState error={result.error} retry={() => void result.refetch()} />}
    {user?.role === "admin" || user?.permissions.chats ? <Item title="صف پشتیبانی" icon="headset-outline" onPress={() => router.push("/office/support")} /> : null}
    <OfficeLinks />
  </Page>;
}

type Complaint = {
  id: number; orderId: number; reason: string; status: string; canDefend: boolean;
  createdAt: string | null; resolution?: string | null;
};
const complaintStates: Record<string, string> = { open: "ثبت‌شده", under_review: "در حال بررسی", resolved: "رسیدگی‌شده", rejected: "ردشده" };

export function ComplaintsScreen() {
  const online = useSession((value) => value.status === "verified");
  const result = useAccountResource<Complaint[]>("/api/complaints", { enabled: online });
  const action = useOnlineAction();
  const [selected, setSelected] = useState<number>();
  const [defense, setDefense] = useState("");
  return <Page refresh={() => { if (online) void result.refetch(); }} refreshing={result.isRefetching}>
    <Heading title="پرونده‌های شکایت" />
    {!online ? <State title="مشاهدهٔ پرونده به اتصال نیاز دارد" />
      : result.data ? result.data.value.length ? result.data.value.map((complaint) => <Panel key={complaint.id}>
        <Copy variant="heading">پروندهٔ {number(complaint.id)} · {complaintStates[complaint.status] ?? "وضعیت نامشخص"}</Copy>
        <Copy>{complaint.reason}</Copy>
        <Copy variant="small" tone="muted">{date(complaint.createdAt)}</Copy>
        {complaint.resolution ? <Copy>{complaint.resolution}</Copy> : null}
        {complaint.canDefend ? selected === complaint.id ? <>
          <Field label="متن دفاعیه" multiline maxLength={3000} value={defense} onChangeText={setDefense} />
          {action.error ? <Notice message={action.error.message} warning /> : null}
          <Action label="ثبت دفاعیه" pending={action.isPending} disabled={!defense.trim()} onPress={() => action.mutate({
            path: "/api/complaints/" + complaint.id + "/defense", body: { text: defense.trim() },
          }, { onSuccess: () => { setSelected(undefined); setDefense(""); } })} />
        </> : <Action label="نوشتن دفاعیه" variant="secondary" onPress={() => { setSelected(complaint.id); setDefense(""); }} /> : null}
      </Panel>) : <State title="پرونده‌ای وجود ندارد" />
        : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Page>;
}
