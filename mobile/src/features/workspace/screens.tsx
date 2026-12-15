import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { canOpen } from "@/auth/access";
import { recheckSession, signOut, useSession } from "@/auth/session";
import { asciiDigits, date, money, number, positiveId } from "@/core/format";
import { useConnectivity } from "@/core/network";
import { confirmAction } from "@/features/orders/screens";
import { OfficeLinks } from "@/features/office/layout";
import { Action, BrandMark, Copy, Field, Heading, Item, LoadState, Notice, Page, Panel, State } from "@/ui/native";
import { useAccountResource, useOnlineAction } from "./repository";
import { InstituteMembership } from "./institute";

export function AccountScreen() {
  const router = useRouter();
  const { status, user } = useSession();
  const [logoutError, setLogoutError] = useState(false);
  const online = status === "verified";
  return <Page>
    <BrandMark />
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
    <Item title="خدمات" icon="grid-outline" onPress={() => router.push("/services")} />
    {logoutError ? <Notice message="حذف نشست از دستگاه کامل نشد. دوباره تلاش کنید." warning /> : null}
    <Action label="خروج از حساب" variant="danger" icon="log-out-outline" onPress={() => confirmAction("خروج از حساب",
      "برای ورود دوباره به کد پیامک نیاز دارید. پیش‌نویس‌های محلی حساب پاک می‌شوند.",
      () => void signOut().then(() => router.replace("/login")).catch(() => setLogoutError(true)))} />
  </Page>;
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
  const { status, scope } = useSession();
  const profile = useAccountResource<Profile>("/api/users/me");
  return <Page refresh={() => { if (status === "verified") void profile.refetch(); }} refreshing={profile.isRefetching}>
    <Heading title="پروفایل" />
    {status !== "verified" ? <State title="پروفایل به اتصال نیاز دارد" icon="cloud-offline-outline" />
      : profile.data ? <><ProfileForm key={scope} profile={profile.data.value} /><InstituteMembership /></> : <LoadState error={profile.error} retry={() => void profile.refetch()} />}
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
    refreshing={wallet.isRefetching || charges.isRefetching}>
    <Heading title="کیف پول" />
    {!online ? <State title="کیف پول به اتصال اینترنت نیاز دارد" icon="cloud-offline-outline" />
      : wallet.data ? <>
        <Panel accent><Copy variant="small" tone="brand">موجودی تأییدشده توسط سرور</Copy>
          <Copy variant="title">{money(wallet.data.value.balance)}</Copy><Copy variant="small" tone="muted">به‌روزرسانی {date(wallet.data.savedAt)}</Copy></Panel>
        {user?.role === "customer" ? <Action label="کارت‌های واریز" icon="card-outline" onPress={() => router.push("/customer/wallet/charge")} /> : null}
        {user && ["operator", "institute_manager"].includes(user.role) ? settle ? <Panel>
          <Field label="مبلغ تسویه به تومان" ltr value={amount} onChangeText={setAmount} keyboardType="number-pad" maxLength={12} />
          <Action label="ثبت درخواست تسویه" pending={action.isPending} disabled={!/^\d+$/.test(asciiDigits(amount))}
            onPress={() => confirmAction("درخواست تسویه", "این درخواست برای بررسی ثبت شود؟", () => action.mutate({
              path: "/api/wallet/settlements", body: { amount: Number(asciiDigits(amount)) },
            }, { onSuccess: () => { setSettle(false); setAmount(""); } }))} />
        </Panel> : <Action label="درخواست تسویه" variant="secondary" onPress={() => setSettle(true)} /> : null}
        {action.error ? <Notice message={action.error.message} warning /> : null}
        <Copy variant="heading">گردش حساب</Copy>
        {wallet.data.value.transactions.length ? wallet.data.value.transactions.slice(0, limit).map((transaction) => <Item key={transaction.id}
          title={transaction.description || "تراکنش"} summary={date(transaction.createdAt)} meta={money(transaction.amount)} />)
          : <State title="تراکنشی ثبت نشده است" />}
        {wallet.data.value.transactions.length > limit ? <Action label="تراکنش‌های بیشتر" variant="secondary" onPress={() => setLimit((value) => value + 20)} /> : null}
        {charges.data?.value.length ? <>
          <Copy variant="heading">رسیدهای شارژ</Copy>
          {charges.data.value.map((charge) => <Panel key={charge.id}>
            <Copy variant="heading">{money(charge.amount)}</Copy>
            <Copy>{chargeLabels[charge.status] || "وضعیت نامشخص"} · {date(charge.createdAt)}</Copy>
            {charge.reviewNote ? <Copy tone="muted">{charge.reviewNote}</Copy> : null}
            {charge.status === "pending" ? <Action label="لغو درخواست شارژ" variant="danger" pending={action.isPending}
              onPress={() => confirmAction("لغو رسید", "درخواست بررسی این رسید لغو شود؟",
                () => action.mutate({ path: "/api/wallet/charges/" + charge.id, method: "DELETE" }))} /> : null}
          </Panel>)}
        </> : null}
      </> : <LoadState error={wallet.error} retry={() => void wallet.refetch()} />}
  </Page>;
}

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

type Ticket = { id: number; title: string; status: string; lastMessage: string | null; lastMessageAt: string | null };
type Reply = { id: number; senderRole: string; body: string; createdAt: string | null };

export function SupportScreen({ office = false }: { office?: boolean }) {
  const router = useRouter();
  const online = useSession((value) => value.status === "verified");
  const tickets = useAccountResource<Ticket[]>("/api/support/requests", { enabled: online });
  const action = useOnlineAction<Ticket>();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [creating, setCreating] = useState(false);
  return <Page refresh={() => { if (online) void tickets.refetch(); }} refreshing={tickets.isRefetching}>
    <Heading title={office ? "صف پشتیبانی" : "مرکز پشتیبانی"} />
    {!online ? <State title="پشتیبانی به اتصال نیاز دارد" /> : <>
      {!office ? creating ? <Panel>
        <Field label="موضوع" value={title} onChangeText={setTitle} maxLength={160} />
        <Field label="متن درخواست" value={body} onChangeText={setBody} multiline maxLength={5000} />
        {action.error ? <Notice message={action.error.message} warning /> : null}
        <Action label="ثبت درخواست" pending={action.isPending} disabled={!title.trim() || !body.trim()}
          onPress={() => action.mutate({ path: "/api/support/requests", body: { title: title.trim(), body: body.trim() } },
            { onSuccess: (ticket) => {
              setCreating(false); setBody(""); setTitle("");
              router.push({ pathname: "/support-center/[id]", params: { id: String(ticket.id) } });
            } })} />
      </Panel> : <Action label="درخواست پشتیبانی جدید" icon="add-outline" onPress={() => setCreating(true)} /> : null}
      {tickets.data ? tickets.data.value.length ? tickets.data.value.map((ticket) => <Item key={ticket.id}
        title={ticket.title} summary={ticket.lastMessage} meta={date(ticket.lastMessageAt)}
        onPress={() => router.push({ pathname: office ? "/office/support/[id]" : "/support-center/[id]", params: { id: String(ticket.id) } })} />)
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
