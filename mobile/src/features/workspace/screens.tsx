import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { canOpen } from "@/auth/access";
import { recheckSession, signOut, useSession } from "@/auth/session";
import { asciiDigits, date, money, number, positiveId, searchText } from "@/core/format";
import { useConnectivity } from "@/core/network";
import { fonts, useColors } from "@/design-system/theme";
import { confirmAction } from "@/features/orders/screens";
import { OfficeLinks } from "@/features/office/layout";
import { Action, Copy, Field, Heading, Item, LoadState, Notice, Page, Panel, SearchField, State } from "@/ui/native";
import { useAccountResource, useOnlineAction } from "./repository";
import { InstituteMembership } from "./institute";
import { workspaceDock, workspaceMenu } from "./navigation";

export function AccountScreen() {
  const router = useRouter();
  const { status, user } = useSession();
  const online = status === "verified";
  return <Page>
    <Heading title={user?.fullName || "حساب کاربری"} />
    {user?.role === "customer" ? <Item title="درخواست‌های من" icon="receipt-outline" onPress={() => router.push("/customer")} /> : null}
    {user?.role === "operator" || user?.role === "institute_manager" ? <Item title="میز کار اپراتور" icon="briefcase-outline" onPress={() => router.push("/operator")} /> : null}
    {user?.role === "institute_manager" ? <Item title="پنل مؤسسه" icon="business-outline" onPress={() => router.push("/institute")} /> : null}
    {canOpen(user, online, ["support", "admin"], "dashboard") ? <Item title="داشبورد مدیریت" icon="stats-chart-outline" onPress={() => router.push("/office/admin")} /> : null}
    {canOpen(user, online, ["support", "admin"], "chats") ? <Item title="صف پشتیبانی" icon="headset-outline" onPress={() => router.push("/office/support")} /> : null}
    <OfficeLinks />
    {online ? <Item title="پروفایل" icon="person-outline" onPress={() => router.push("/profile")} /> : <Notice message="برخی بخش‌های حساب در زمان اتصال در دسترس هستند." />}
    {online && user && ["customer", "operator", "institute_manager"].includes(user.role)
      ? <Item title="مرکز پشتیبانی" icon="headset-outline" onPress={() => router.push("/support-center")} /> : null}
    {user && ["customer", "operator", "institute_manager"].includes(user.role)
      ? <Item title="صف ارسال" icon="cloud-upload-outline" onPress={() => router.push("/outbox")} /> : null}
    <AccountSignOut />
  </Page>;
}

function AccountSignOut() {
  const router = useRouter();
  const [logoutError, setLogoutError] = useState(false);
  return <>
    {logoutError ? <Notice message="حذف نشست از دستگاه کامل نشد. دوباره تلاش کنید." warning /> : null}
    <Action label="خروج از حساب" variant="danger" icon="log-out-outline" onPress={() => confirmAction("خروج از حساب",
      "برای ورود دوباره به کد پیامک نیاز دارید. پیش‌نویس‌های محلی حساب پاک می‌شوند.",
      () => void signOut().then(() => router.replace("/login")).catch(() => setLogoutError(true)))} />
  </>;
}

type Profile = {
  id: number;
  phone: string;
  fullName: string;
  nationalId: string | null;
  email: string | null;
  address: string | null;
  postalCode: string | null;
  sheba: string | null;
};

function ProfileForm({ profile }: { profile: Profile }) {
  const mutation = useOnlineAction<Profile>();
  const [fullName, setName] = useState(profile.fullName);
  const [nationalId, setNationalId] = useState(profile.nationalId ?? "");
  const [email, setEmail] = useState(profile.email ?? "");
  const [address, setAddress] = useState(profile.address ?? "");
  const [postalCode, setPostalCode] = useState(profile.postalCode ?? "");
  const [sheba, setSheba] = useState(profile.sheba ?? "");
  const [saved, setSaved] = useState(false);
  const fields: { label: string; value: string; setter: (value: string) => void; max: number; ltr?: boolean; editable?: boolean }[] = [
    { label: "نام و نام خانوادگی", value: fullName, setter: setName, max: 120 },
    { label: "کد ملی", value: nationalId, setter: setNationalId, max: 10, ltr: true, editable: !profile.nationalId },
    { label: "ایمیل", value: email, setter: setEmail, max: 120, ltr: true },
    { label: "نشانی", value: address, setter: setAddress, max: 500 },
    { label: "کد پستی", value: postalCode, setter: setPostalCode, max: 10, ltr: true },
    { label: "شماره شبا", value: sheba, setter: setSheba, max: 28, ltr: true, editable: !profile.sheba },
  ];
  return <Panel>
    <Copy tone="muted">{profile.phone}</Copy>
    {fields.map((field) => <Field key={field.label} label={field.label} value={field.value} ltr={field.ltr}
      autoCapitalize="none" maxLength={field.max} editable={field.editable !== false && !mutation.isPending}
      onChangeText={(text) => { setSaved(false); field.setter(text); }} />)}
    {mutation.error ? <Notice message={mutation.error.message} warning /> : null}
    {saved ? <Notice message="پروفایل در سرور ذخیره شد." /> : null}
    <Action label="ذخیرهٔ پروفایل" pending={mutation.isPending} disabled={!fullName.trim()}
      onPress={() => mutation.mutate({
        path: "/api/users/me", method: "PATCH", body: {
          fullName, email, address, postalCode: asciiDigits(postalCode),
          ...(profile.nationalId ? {} : { nationalId: asciiDigits(nationalId) }),
          ...(profile.sheba ? {} : { sheba: asciiDigits(sheba) }),
        },
      }, { onSuccess: () => { setSaved(true); void recheckSession(); } })} />
  </Panel>;
}

export function ProfileScreen() {
  const router = useRouter();
  const colors = useColors();
  const { status, scope, user } = useSession();
  const profile = useAccountResource<Profile>("/api/users/me");
  const [tab, setTab] = useState<"sections" | "settings">("sections");
  const [edit, setEdit] = useState(false);
  const online = status === "verified";
  const value = profile.data?.value;
  const fullName = value?.fullName || user?.fullName || "پروفایل من";
  const roleLabels = { customer: "مشتری", operator: "اپراتور", institute_manager: "مدیر مؤسسه", support: "پشتیبان", admin: "مالک" };
  const links = user ? workspaceDock(user.role).filter((entry) => entry.href !== "/profile") : [];
  const officeLinks = user ? workspaceMenu(user, online).flatMap((entry) => "links" in entry ? entry.links : [entry]) : [];
  return <Page refresh={() => { if (status === "verified") void profile.refetch(); }} refreshing={profile.isRefetching}>
    <Panel accent style={accountStyles.hero}>
      <View style={accountStyles.row}>
        <View style={[accountStyles.initial, { backgroundColor: colors.surface }]}><Copy variant="title" tone="brand">{fullName.charAt(0)}</Copy></View>
        <View style={accountStyles.fill}>
          <Copy variant="heading">{fullName}</Copy>
          {value?.phone ? <Copy tone="muted">{value.phone}</Copy> : null}
          {user ? <View style={accountStyles.roleRow}>
            <Copy variant="small" tone="brand" style={[accountStyles.badge, { backgroundColor: colors.surface }]}>{roleLabels[user.role]}</Copy>
            <Copy variant="small" style={[accountStyles.badge, accountStyles.activeBadge]}>{user.status === "active" ? "فعال" : "در حال بررسی"}</Copy>
          </View> : null}
        </View>
      </View>
      <Action label={edit ? "بستن ویرایش پروفایل" : "ویرایش پروفایل"} icon="create-outline" variant="secondary" disabled={!online || !value}
        onPress={() => setEdit(!edit)} />
    </Panel>
    {!online ? <Notice message="برای تغییر اطلاعات حساب به اینترنت متصل شوید." /> : null}
    {online && !value ? <LoadState error={profile.error} retry={() => void profile.refetch()} /> : null}
    {edit && value && online ? <ProfileForm key={scope} profile={value} /> : null}
    <View style={accountStyles.tabs}>
      {(["sections", "settings"] as const).map((next) => <Pressable key={next} accessibilityRole="tab" accessibilityState={{ selected: next === tab }}
        onPress={() => setTab(next)} style={[accountStyles.tab, { borderColor: colors.border, backgroundColor: next === tab ? colors.alt : colors.surface }]}>
        <Ionicons name={next === "sections" ? "grid-outline" : "settings-outline"} size={17} color={colors.brand} />
        <Copy tone="brand" style={accountStyles.bold}>{next === "sections" ? "بخش‌های من" : "تنظیمات حساب"}</Copy>
      </Pressable>)}
    </View>
    {tab === "sections" ? <Panel style={accountStyles.sectionPanel}>
      <View style={accountStyles.sectionHeader}><Copy variant="heading">بخش‌های من</Copy><Copy variant="small" tone="muted">مسیر کوتاه به کارها و خدمات شما</Copy></View>
      {[...links, ...officeLinks].map((link) => <Pressable accessibilityRole="button" key={link.label} onPress={() => router.push(link.href)}
        style={[accountStyles.navigationRow, { borderColor: colors.border }]}>
        <View style={[accountStyles.navigationIcon, { backgroundColor: colors.alt }]}><Ionicons name={link.icon} size={18} color={colors.brand} /></View>
        <Copy variant="heading" style={accountStyles.fill}>{link.label}</Copy>
        <Ionicons name="chevron-back-outline" size={17} color={colors.muted} />
      </Pressable>)}
      {user?.role === "customer" ? <Pressable accessibilityRole="button" onPress={() => router.push("/customer/complaints")}
        style={[accountStyles.navigationRow, { borderColor: colors.border }]}>
        <Ionicons name="flag-outline" size={18} color={colors.brand} /><Copy variant="heading" style={accountStyles.fill}>پیگیری مشکلات</Copy>
        <Ionicons name="chevron-back-outline" size={17} color={colors.muted} />
      </Pressable> : null}
      {online && user && ["customer", "operator", "institute_manager"].includes(user.role) ? <Pressable accessibilityRole="button"
        onPress={() => router.push("/support-center")} style={[accountStyles.navigationRow, { borderColor: colors.border }]}>
        <Ionicons name="headset-outline" size={18} color={colors.brand} /><Copy variant="heading" style={accountStyles.fill}>مرکز پشتیبانی</Copy>
        <Ionicons name="chevron-back-outline" size={17} color={colors.muted} />
      </Pressable> : null}
    </Panel> : <>
      {online ? <InstituteMembership /> : null}
      <Item title="صف ارسال" icon="cloud-upload-outline" onPress={() => router.push("/outbox")} />
      <AccountSignOut />
    </>}
  </Page>;
}

type Wallet = {
  balance: number;
  transactions: { id: number; kind: string; amount: number; description: string; createdAt: string | null }[];
};
type Charge = { id: number; amount: number; status: string; createdAt: string | null; reviewNote: string | null };
const chargeLabels: Record<string, string> = { pending: "در انتظار بررسی", approved: "تأییدشده", rejected: "ردشده", cancelled: "لغوشده" };

export function WalletScreen() {
  const router = useRouter();
  const colors = useColors();
  const { status, user } = useSession();
  const available = useConnectivity((value) => value.available);
  const online = status === "verified" && available !== false;
  const wallet = useAccountResource<Wallet>("/api/wallet", { enabled: online });
  const charges = useAccountResource<Charge[]>("/api/wallet/charges", { enabled: online && user?.role === "customer" });
  const action = useOnlineAction();
  const [settle, setSettle] = useState(false);
  const [amount, setAmount] = useState("");
  const [limit, setLimit] = useState(20);
  return <Page refresh={() => { if (online) { void wallet.refetch(); if (user?.role === "customer") void charges.refetch(); } }}
    refreshing={wallet.isRefetching || charges.isRefetching}
    footer={online && wallet.data && user?.role === "customer" ? <View style={[accountStyles.walletFooter, { backgroundColor: colors.background }]}>
      <Action label="شارژ کیف پول" icon="add-outline" onPress={() => router.push("/customer/wallet/charge")} />
    </View> : null}>
    {!online ? <State title="کیف پول به اتصال اینترنت نیاز دارد" icon="cloud-offline-outline" />
      : wallet.data ? <>
        <Panel style={accountStyles.balanceCard}>
          <View style={accountStyles.row}>
            <View style={[accountStyles.navigationIcon, { backgroundColor: colors.alt }]}><Ionicons name="wallet-outline" size={21} color={colors.text} /></View>
            <View style={accountStyles.fill}><Copy variant="heading">موجودی کیف پول</Copy><Copy variant="small" tone="muted">موجود برای پرداخت و ثبت سفارش</Copy></View>
          </View>
          <View style={accountStyles.balance}><Copy variant="title" style={accountStyles.balanceAmount}>{number(wallet.data.value.balance)}</Copy><Copy tone="muted">تومان</Copy></View>
          <View style={[accountStyles.balanceNote, { borderColor: colors.border }]}>
            <Ionicons name="lock-closed-outline" size={13} color={colors.muted} /><Copy variant="small" tone="muted">موجودی تأییدشده · {date(wallet.data.savedAt)}</Copy>
          </View>
        </Panel>
        {user && ["operator", "institute_manager"].includes(user.role) ? settle ? <Panel>
          <Field label="مبلغ تسویه به تومان" ltr value={amount} onChangeText={setAmount} keyboardType="number-pad" maxLength={12} />
          <Action label="ثبت درخواست تسویه" pending={action.isPending} disabled={!/^\d+$/.test(asciiDigits(amount))}
            onPress={() => confirmAction("درخواست تسویه", "این درخواست برای بررسی ثبت شود؟", () => action.mutate({
              path: "/api/wallet/settlements", body: { amount: Number(asciiDigits(amount)) },
            }, { onSuccess: () => { setSettle(false); setAmount(""); } }))} />
        </Panel> : <Action label="درخواست تسویه" variant="secondary" onPress={() => setSettle(true)} /> : null}
        {action.error ? <Notice message={action.error.message} warning /> : null}
        {user?.role === "customer" ? <Panel>
          <Copy variant="heading">درخواست‌های شارژ</Copy>
          <Copy variant="small" tone="muted">وضعیت بررسی و پیام مدیر را از همین‌جا ببینید.</Copy>
          {charges.data ? charges.data.value.length ? charges.data.value.map((charge) => <View key={charge.id} style={[accountStyles.chargeRow, { borderColor: colors.border }]}>
            <Copy variant="heading">{money(charge.amount)}</Copy>
            <Copy>{chargeLabels[charge.status] || "وضعیت نامشخص"} · {date(charge.createdAt)}</Copy>
            {charge.reviewNote ? <Copy tone="muted">{charge.reviewNote}</Copy> : null}
            {charge.status === "pending" ? <Action label="لغو درخواست شارژ" variant="danger" pending={action.isPending}
              onPress={() => confirmAction("لغو رسید", "درخواست بررسی این رسید لغو شود؟",
                () => action.mutate({ path: "/api/wallet/charges/" + charge.id, method: "DELETE" }))} /> : null}
          </View>) : <View style={accountStyles.emptyCharges}>
            <View style={[accountStyles.navigationIcon, { backgroundColor: colors.alt }]}><Ionicons name="card-outline" size={20} color={colors.muted} /></View>
            <Copy variant="heading">هنوز درخواستی ثبت نکرده‌اید</Copy>
            <Copy variant="small" tone="muted" style={accountStyles.centerText}>پس از ثبت رسید، وضعیت آن در این بخش نمایش داده می‌شود.</Copy>
          </View> : <LoadState error={charges.error} retry={() => void charges.refetch()} />}
        </Panel> : null}
        <Panel style={accountStyles.sectionPanel}>
          <View style={accountStyles.sectionHeader}><Copy variant="heading">گردش حساب</Copy></View>
          {wallet.data.value.transactions.length ? wallet.data.value.transactions.slice(0, limit).map((transaction) =>
            <View key={transaction.id} style={[accountStyles.navigationRow, { borderColor: colors.border }]}>
              <View style={[accountStyles.navigationIcon, { backgroundColor: colors.alt }]}><Ionicons name={transaction.amount > 0 ? "add-outline" : "remove-outline"} size={17} color={colors.muted} /></View>
              <View style={accountStyles.fill}><Copy style={accountStyles.bold}>{transaction.description || "تراکنش"}</Copy><Copy variant="small" tone="muted">{date(transaction.createdAt)}</Copy></View>
              <Copy tone="brand">{money(transaction.amount)}</Copy>
            </View>) : <View style={accountStyles.sectionHeader}><Copy tone="muted">تراکنشی ثبت نشده است.</Copy></View>}
        </Panel>
        {wallet.data.value.transactions.length > limit ? <Action label="تراکنش‌های بیشتر" variant="secondary" onPress={() => setLimit((value) => value + 20)} /> : null}
      </> : <LoadState error={wallet.error} retry={() => void wallet.refetch()} />}
  </Page>;
}

const accountStyles = StyleSheet.create({
  hero: { borderRadius: 22, padding: 20, gap: 16 },
  row: { direction: "rtl", flexDirection: "row", alignItems: "center", gap: 12 },
  initial: { width: 63, height: 63, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  fill: { flex: 1 },
  roleRow: { flexDirection: "row", gap: 6, marginTop: 6 },
  badge: { borderRadius: 6, paddingHorizontal: 8, fontSize: 10 },
  activeBadge: { backgroundColor: "#DEEFE8", color: "#087660" },
  tabs: { flexDirection: "row", gap: 10, direction: "rtl" },
  tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", minHeight: 45, borderWidth: 1, borderRadius: 11, gap: 7 },
  bold: { fontFamily: fonts.strong },
  sectionPanel: { padding: 0, gap: 0, overflow: "hidden" },
  sectionHeader: { padding: 16, gap: 4 },
  navigationRow: { direction: "rtl", flexDirection: "row", alignItems: "center", padding: 14, minHeight: 64, gap: 10, borderTopWidth: 1 },
  navigationIcon: { width: 39, height: 39, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  balanceCard: { borderRadius: 21, padding: 20, gap: 14 },
  balance: { direction: "rtl", flexDirection: "row", alignItems: "baseline", gap: 8 },
  balanceAmount: { fontSize: 28 },
  balanceNote: { flexDirection: "row", alignItems: "center", paddingTop: 10, borderTopWidth: 1, gap: 6 },
  walletFooter: { direction: "rtl", alignItems: "flex-end", paddingHorizontal: 16, paddingTop: 5, paddingBottom: 8 },
  chargeRow: { borderTopWidth: 1, paddingTop: 12, gap: 6 },
  emptyCharges: { alignItems: "center", paddingVertical: 16, gap: 8 },
  centerText: { textAlign: "center" },
  inboxPanel: { flexGrow: 1 },
  inboxRow: { borderTopWidth: 1, padding: 14, gap: 6 },
});

type DepositCard = { id: number; title: string; maskedNumber: string; bankName: string | null };

export function ChargeScreen() {
  const online = useSession((value) => value.status === "verified");
  const cards = useAccountResource<DepositCard[]>("/api/deposit-cards", { enabled: online });
  return <Page>
    <Heading title="کارت‌های واریز" />
    {!online ? <State title="دریافت کارت‌های واریز به اتصال نیاز دارد" />
      : cards.data ? cards.data.value.length ? cards.data.value.map((card) => <Item key={card.id} title={card.title}
        summary={card.bankName} meta={card.maskedNumber} />) : <State title="کارت فعالی ثبت نشده است" />
        : <LoadState error={cards.error} retry={() => void cards.refetch()} />}
    <Notice message="ارسال رسید از این نسخهٔ اندروید در دسترس نیست." />
  </Page>;
}

type Ticket = {
  id: number; title: string; status: string; lastMessage: string | null; lastMessageAt: string | null;
  userId: number; userName: string | null; userPhone: string | null; hasUnread: boolean;
};
type Reply = { id: number; senderRole: string; body: string; createdAt: string | null };

function StaffInbox() {
  const router = useRouter();
  const colors = useColors();
  const tickets = useAccountResource<Ticket[]>("/api/support/requests");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<number>();
  const users = new Map<number, Ticket[]>();
  for (const ticket of tickets.data?.value ?? []) {
    const group = users.get(ticket.userId) ?? [];
    group.push(ticket);
    users.set(ticket.userId, group);
  }
  const match = searchText(query);
  const visible = [...users.values()].filter((group) => {
    const first = group[0];
    return first && searchText([first.userName, first.userId, first.userPhone].join(" ")).includes(match);
  });
  const open = selected === undefined ? undefined : users.get(selected);
  return <Page refresh={() => void tickets.refetch()} refreshing={tickets.isRefetching}>
    <Copy variant="small" tone="muted">کاربر را پیدا کنید، درخواستش را انتخاب کنید و پاسخ دهید.</Copy>
    {tickets.data ? <Panel style={[accountStyles.sectionPanel, accountStyles.inboxPanel]}>
      <View style={accountStyles.sectionHeader}>
        <View style={accountStyles.row}><Copy variant="heading" style={accountStyles.fill}>{open?.[0]?.userName || "کاربران"}</Copy>
          <Copy variant="small" tone="muted">{number(open?.length ?? visible.length)}</Copy></View>
        {open ? <Action label="بازگشت به کاربران" variant="secondary" onPress={() => setSelected(undefined)} />
          : <SearchField label="جستجوی کاربران" value={query} onChangeText={setQuery} placeholder="نام، شماره یا شناسه" />}
      </View>
      {open ? open.map((ticket) => <Pressable key={ticket.id} accessibilityRole="button"
        style={[accountStyles.inboxRow, { borderColor: colors.border }]} onPress={() => router.push({ pathname: "/office/support/[id]", params: { id: String(ticket.id) } })}>
        <Copy variant="heading">{ticket.title}</Copy>
        {ticket.lastMessage ? <Copy tone="muted" numberOfLines={2}>{ticket.lastMessage}</Copy> : null}
        <Copy variant="small" tone="muted">{date(ticket.lastMessageAt)}</Copy>
      </Pressable>) : visible.map((group) => {
        const first = group[0];
        if (!first) return null;
        return <Pressable key={first.userId} accessibilityRole="button" onPress={() => setSelected(first.userId)}
          style={[accountStyles.inboxRow, { borderColor: colors.border }]}>
          <View style={accountStyles.row}>
            <Copy variant="heading" style={accountStyles.fill}>{first.userName ?? `کاربر ${number(first.userId)}`}</Copy>
            {group.some((ticket) => ticket.hasUnread) ? <Copy tone="brand" variant="small" style={[accountStyles.badge, { backgroundColor: colors.alt }]}>
              {number(group.filter((ticket) => ticket.hasUnread).length)}
            </Copy> : null}
          </View>
          {first.userPhone ? <Copy variant="small" tone="muted">{first.userPhone}</Copy> : null}
          <View style={accountStyles.row}><Copy variant="small" tone="muted" style={accountStyles.fill}>شناسهٔ {number(first.userId)}</Copy>
            <Copy variant="small" tone="muted">{number(group.length)} درخواست</Copy></View>
        </Pressable>;
      })}
      {!visible.length && !open ? <View style={accountStyles.sectionHeader}><Copy tone="muted">{match ? "کاربری پیدا نشد." : "درخواستی ثبت نشده است."}</Copy></View> : null}
    </Panel> : <LoadState error={tickets.error} retry={() => void tickets.refetch()} />}
  </Page>;
}

export function SupportScreen({ office = false }: { office?: boolean }) {
  return office ? <StaffInbox /> : <CustomerSupport />;
}

function CustomerSupport() {
  const router = useRouter();
  const online = useSession((value) => value.status === "verified");
  const tickets = useAccountResource<Ticket[]>("/api/support/requests", { enabled: online });
  const action = useOnlineAction<Ticket>();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [creating, setCreating] = useState(false);
  return <Page refresh={() => { if (online) void tickets.refetch(); }} refreshing={tickets.isRefetching}>
    <Copy tone="muted">درخواست‌های پشتیبانی و پاسخ‌ها را در همین بخش پیگیری کنید.</Copy>
    {!online ? <State title="پشتیبانی به اتصال نیاز دارد" /> : <>
      {creating ? <Panel>
        <Field label="موضوع" value={title} onChangeText={setTitle} maxLength={160} />
        <Field label="متن درخواست" value={body} onChangeText={setBody} multiline maxLength={5000} />
        {action.error ? <Notice message={action.error.message} warning /> : null}
        <Action label="ثبت درخواست" pending={action.isPending} disabled={!title.trim() || !body.trim()}
          onPress={() => action.mutate({ path: "/api/support/requests", body: { title: title.trim(), body: body.trim() } },
            { onSuccess: (ticket) => {
              setCreating(false); setBody(""); setTitle("");
              router.push({ pathname: "/support-center/[id]", params: { id: String(ticket.id) } });
            } })} />
      </Panel> : <Action label="درخواست پشتیبانی جدید" icon="add-outline" onPress={() => setCreating(true)} />}
      {tickets.data ? tickets.data.value.length ? tickets.data.value.map((ticket) => <Item key={ticket.id}
        title={ticket.title} summary={ticket.lastMessage} meta={date(ticket.lastMessageAt)}
        onPress={() => router.push({ pathname: "/support-center/[id]", params: { id: String(ticket.id) } })} />)
        : <State title="درخواست پشتیبانی وجود ندارد" />
        : <LoadState error={tickets.error} retry={() => void tickets.refetch()} />}
    </>}
  </Page>;
}

export function SupportDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const requestId = positiveId(id);
  const online = useSession((value) => value.status === "verified");
  const path = "/api/support/requests/" + requestId + "/messages";
  const messages = useAccountResource<Reply[]>(path, { enabled: online && requestId > 0 });
  const action = useOnlineAction();
  const [body, setBody] = useState("");
  return <Page refresh={() => { if (online && requestId) void messages.refetch(); }} refreshing={messages.isRefetching}>
    <Heading title="گفتگوی پشتیبانی" summary={requestId > 0 ? "درخواست " + number(requestId) : undefined} />
    {!requestId || !online ? <State title={requestId ? "گفتگو به اتصال نیاز دارد" : "شناسهٔ درخواست معتبر نیست"} />
      : messages.data ? <>
        {messages.data.value.map((message) => <Panel key={message.id} accent={message.senderRole === "staff"}>
          <Copy>{message.body}</Copy><Copy variant="small" tone="muted">{date(message.createdAt)}</Copy>
        </Panel>)}
        <Field label="پیام" value={body} onChangeText={setBody} maxLength={5000} multiline />
        {action.error ? <Notice warning message={action.error.message} /> : null}
        <Action label="ارسال پیام" icon="send-outline" pending={action.isPending} disabled={!body.trim()}
          onPress={() => {
            const form = new FormData();
            form.append("body", body.trim());
            action.mutate({ path, body: form }, { onSuccess: () => setBody("") });
          }} />
      </> : <LoadState error={messages.error} retry={() => void messages.refetch()} />}
  </Page>;
}
