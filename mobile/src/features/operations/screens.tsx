import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSession } from "@/auth/session";
import { date, money, number } from "@/core/format";
import { fonts, useColors } from "@/design-system/theme";
import { type Order } from "@/features/orders/contracts";
import { useOrdersList } from "@/features/orders/repository";
import { OrderRows, confirmAction } from "@/features/orders/screens";
import { useAccountResource, useOnlineAction } from "@/features/workspace/repository";
import { TeamTools } from "@/features/workspace/institute";
import { Action, Copy, Field, Heading, Item, LoadState, Notice, Page, Panel, State } from "@/ui/native";
import { Metrics } from "./metrics";

type Availability = { isOnline: boolean; avgRating?: number; ratingCount?: number };
type Member = { id: number; fullName: string; phone: string; avgRating?: number };
type Point = { count: number; earned: number };
type Performance = { hourly: Point[]; daily: Point[]; monthly: Point[] };
const periods = [
  { label: "روز", series: "hourly", length: 24 }, { label: "هفته", series: "daily", length: 7 },
  { label: "۳۰ روز", series: "daily", length: 30 }, { label: "۳ ماه", series: "monthly", length: 3 },
  { label: "۶ ماه", series: "monthly", length: 6 }, { label: "یک سال", series: "monthly", length: 12 },
] as const;

function ratingLabel(value: number | undefined, count?: number) {
  return value !== undefined && value > 0 && count !== 0 ? number(value) : "—";
}

function PerformanceReport({ institute = false }: { institute?: boolean }) {
  const result = useAccountResource<Performance>(institute ? "/api/users/institute/stats" : "/api/users/me/stats");
  const colors = useColors();
  const [period, setPeriod] = useState<(typeof periods)[number]>(periods[4]);
  const points = result.data?.value[period.series]?.slice(-period.length) ?? [];
  const maximum = Math.max(1, ...points.map((point) => point.count));
  const activityCount = points.reduce((sum, point) => sum + point.count, 0);
  return <>
    {!institute ? <Heading title="گزارش عملکرد" summary="روند کارها، درآمد و کیفیت انجام سفارش‌ها" /> : null}
    <View style={[dashboardStyles.periods, { backgroundColor: colors.alt, borderColor: colors.border }]}>
      {periods.map((option) => <Pressable key={option.label} accessibilityRole="tab" accessibilityState={{ selected: option === period }}
        style={[dashboardStyles.period, option === period && { backgroundColor: colors.surface }]} onPress={() => setPeriod(option)}>
        <Copy variant="small" tone={option === period ? "text" : "muted"} style={dashboardStyles.smallBold}>{option.label}</Copy>
      </Pressable>)}
    </View>
    {result.data ? <Panel>
      <Copy variant="heading">روند سفارش‌ها · {period.label}</Copy>
      {activityCount > 0 ? <View accessible accessibilityLabel={`نمودار ${number(activityCount)} سفارش در ${period.label}`} style={dashboardStyles.sparkline}>
        {points.map((point, index) => <View key={index} style={[dashboardStyles.bar, {
          height: Math.max(3, point.count / maximum * 88), backgroundColor: point.count > 0 ? colors.brand : colors.border,
        }]} />)}
      </View> : <Copy tone="muted">در این بازه سفارشی ثبت نشده است.</Copy>}
      <Copy variant="small" tone="muted">{number(activityCount)} سفارش · درآمد {money(points.reduce((sum, point) => sum + point.earned, 0))}</Copy>
    </Panel> : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </>;
}

export function OperatorScreen() {
  const router = useRouter();
  const user = useSession((state) => state.user);
  const available = useAccountResource<Order[]>("/api/orders/available");
  const profile = useAccountResource<Availability>("/api/users/me");
  const wallet = useAccountResource<{ balance: number }>("/api/wallet");
  const action = useOnlineAction();
  return <Page refresh={() => { void available.refetch(); void profile.refetch(); void wallet.refetch(); }} refreshing={available.isRefetching}>
    {profile.data ? <Panel style={dashboardStyles.welcome}>
      <View style={dashboardStyles.welcomeText}><Copy tone="muted">{user?.fullName ? `خوش آمدی ${user.fullName}؛` : "خوش آمدید"}</Copy>
        <Copy tone="muted">{profile.data.value.isOnline ? "درخواست‌های جدید به‌صورت زنده نمایش داده می‌شوند." : "برای دریافت درخواست، فعالیت را شروع کنید."}</Copy></View>
      <Action label={profile.data.value.isOnline ? "پایان فعالیت" : "شروع فعالیت"} icon={profile.data.value.isOnline ? "notifications-off-outline" : "notifications-outline"} variant="secondary" pending={action.isPending}
        onPress={() => action.mutate({ path: "/api/users/me/online", body: { online: !profile.data?.value.isOnline } })} />
    </Panel> : <LoadState error={profile.error} retry={() => void profile.refetch()} />}
    <Metrics items={[
      { label: "موجودی کیف پول", icon: "wallet-outline", value: wallet.data ? number(wallet.data.value.balance) : "—", unit: "تومان" },
      { label: "امتیاز", icon: "star-outline", value: ratingLabel(profile.data?.value.avgRating, profile.data?.value.ratingCount) },
      { label: "درخواست‌های آماده", icon: "cube-outline", value: available.data ? number(available.data.value.length) : "—" },
      { label: "وضعیت", icon: "person-outline", value: profile.data ? profile.data.value.isOnline ? "آنلاین" : "آفلاین" : "—" },
    ]} />
    {action.error ? <Notice message={action.error.message} warning /> : null}
    <PerformanceReport />
    <Copy variant="heading">درخواست‌های قابل پذیرش {available.data ? `(${number(available.data.value.length)})` : ""}</Copy>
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
  const user = useSession((state) => state.user);
  const list = useAccountResource<Order[]>("/api/orders/institute");
  const team = useAccountResource<Member[]>("/api/users/team");
  const profile = useAccountResource<Availability>("/api/users/me");
  const available = useAccountResource<Order[]>("/api/orders/available");
  const action = useOnlineAction();
  const completed = list.data?.value.filter((row) => row.status === "completed");
  const rated = team.data?.value.filter((member) => (member.avgRating ?? 0) > 0);
  const average = rated?.length ? rated.reduce((sum, member) => sum + (member.avgRating ?? 0), 0) / rated.length : undefined;
  return <Page refresh={() => { void list.refetch(); void team.refetch(); void profile.refetch(); void available.refetch(); }} refreshing={list.isRefetching || team.isRefetching}>
    <Copy tone="muted">درخواست‌ها، عملکرد تیم و درآمد مؤسسه در یک نگاه.</Copy>
    {profile.data ? <Panel style={dashboardStyles.welcome}>
      <View style={dashboardStyles.welcomeText}><Copy variant="heading">{user?.fullName || "مدیر مؤسسه"}</Copy>
        <Copy tone="muted">{profile.data.value.isOnline ? "در حال دریافت درخواست‌ها…" : "دریافت درخواست‌ها خاموش است."}</Copy></View>
      <Action label={profile.data.value.isOnline ? "خاموش کردن" : "روشن کردن"} icon="notifications-outline" variant="secondary" pending={action.isPending}
        onPress={() => action.mutate({ path: "/api/users/me/online", body: { online: !profile.data?.value.isOnline } })} />
    </Panel> : null}
    {action.error ? <Notice message={action.error.message} warning /> : null}
    <Metrics items={[
      { label: "درآمد کل مؤسسه", icon: "wallet-outline", value: completed ? number(completed.reduce((sum, row) => sum + (row.operatorAmount ?? 0), 0)) : "—", unit: "تومان" },
      { label: "اعضای تیم", icon: "people-outline", value: team.data ? number(team.data.value.length) : "—" },
      { label: "کارهای تکمیل‌شده", icon: "checkmark-outline", value: completed ? number(completed.length) : "—" },
      { label: "میانگین امتیاز تیم", icon: "star-outline", value: ratingLabel(average) },
    ]} />
    <Item title="درخواست‌های جدید" meta={available.data ? number(available.data.value.length) : undefined}
      icon="notifications-outline" onPress={() => router.push("/operator")} />
    <Copy variant="heading">سفارش‌های مؤسسه</Copy>
    {list.data ? <OrderRows orders={list.data.value} onSelect={(id) => router.push({ pathname: "/institute/orders/[id]", params: { id: String(id) } })} />
      : <LoadState error={list.error} retry={() => void list.refetch()} />}
    <Item title="پرونده‌های شکایت" icon="flag-outline" onPress={() => router.push("/institute/complaints")} />
  </Page>;
}

export function TeamScreen() {
  const colors = useColors();
  const [section, setSection] = useState<"report" | "attendance" | "members">("report");
  const team = useAccountResource<Member[]>("/api/users/team");
  return <Page refresh={() => void team.refetch()} refreshing={team.isRefetching}>
    <Copy variant="small" tone="muted">گزارش‌ها، قرارداد اپراتورها و تقویم حضور</Copy>
    <View style={[dashboardStyles.periods, { backgroundColor: colors.alt, borderColor: colors.border }]}>
      {(["report", "attendance", "members"] as const).map((next) => <Pressable key={next} accessibilityRole="tab" accessibilityState={{ selected: next === section }}
        style={[dashboardStyles.period, next === section && { backgroundColor: colors.surface }]} onPress={() => setSection(next)}>
        <Copy tone={next === section ? "brand" : "muted"} style={dashboardStyles.smallBold}>{next === "report" ? "گزارش‌ها" : next === "attendance" ? "کارکرد جزئی" : `اعضا (${number(team.data?.value.length ?? 0)})`}</Copy>
      </Pressable>)}
    </View>
    {section === "report" ? <PerformanceReport institute /> : team.data ? <TeamTools section={section} members={team.data.value} />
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
  const stats = result.data?.value;
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    {stats ? <>
      <Metrics items={[
        { label: "کاربران ثبت‌شده", value: number(stats.users.total), icon: "people-outline" },
        { label: "سفارش‌های فعال", value: number(stats.orders.active), icon: "receipt-outline" },
        { label: "اپراتورهای فعال", value: number(stats.users.activeOperators), icon: "briefcase-outline" },
        { label: "مؤسسه‌ها", value: number(stats.users.institutes), icon: "business-outline" },
        { label: "سفارش‌های کامل‌شده", value: number(stats.orders.completed), icon: "checkmark-done-outline" },
        { label: "صندوق امانی", value: number(stats.money.escrow), unit: "تومان", icon: "wallet-outline" },
        { label: "شکایت‌های باز", value: number(stats.alerts.openComplaints), icon: "flag-outline" },
        { label: "درخواست‌های پشتیبانی باز", value: number(stats.alerts.openTickets), icon: "headset-outline" },
      ]} />
    </> : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Page>;
}

const dashboardStyles = StyleSheet.create({
  welcome: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 20 },
  welcomeText: { flex: 1, gap: 5 },
  periods: { direction: "rtl", flexDirection: "row", flexWrap: "wrap", borderWidth: 1, borderRadius: 12, justifyContent: "space-around", padding: 3 },
  period: { minHeight: 40, paddingHorizontal: 8, justifyContent: "center", borderRadius: 8 },
  smallBold: { fontFamily: fonts.strong, fontSize: 11 },
  sparkline: { height: 94, flexDirection: "row", alignItems: "flex-end", gap: 3, direction: "ltr" },
  bar: { flex: 1, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
});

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
