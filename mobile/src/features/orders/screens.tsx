import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, ScrollView, StyleSheet } from "react-native";
import { useSession } from "@/auth/session";
import { date, money, number, positiveId } from "@/core/format";
import { useConnectivity } from "@/core/network";
import { Action, Copy, Field, Heading, Item, LoadState, Notice, Page, Panel, SnapshotNote, State } from "@/ui/native";
import { readMyDraft, useOnlineAction, writeMyDraft } from "@/features/workspace/repository";
import { PrivatePreview } from "@/features/workspace/protected-image";
import { queueOperation } from "@/offline/outbox-runtime";
import { archived, chatLocked, statusLabel, type Order } from "./contracts";
import { InvoiceEditor } from "./invoice-editor";
import { useInvoice, useOrder, useOrderCatalog, useOrderChat, useOrdersList } from "./repository";

export function OrderRows({ orders, onSelect }: { orders: Order[]; onSelect: (id: number) => void }) {
  const [limit, setLimit] = useState(25);
  if (!orders.length) return <State icon="albums-outline" title="درخواستی در این بخش وجود ندارد" />;
  return <>
    {orders.slice(0, limit).map((order) => <Item key={order.id}
      title={order.title}
      icon="receipt-outline"
      summary={"درخواست " + number(order.id) + " · " + (statusLabel[order.status] ?? "وضعیت نامشخص")}
      meta={date(order.createdAt)}
      onPress={() => onSelect(order.id)} />)}
    {orders.length > limit ? <Action variant="secondary" label="درخواست‌های بیشتر" onPress={() => setLimit((value) => value + 25)} /> : null}
  </>;
}

export function OrdersScreen({ history = false }: { history?: boolean }) {
  const router = useRouter();
  const { status, user } = useSession();
  const orders = useOrdersList();
  const data = orders.data?.value.filter((order) => archived.has(order.status) === history);
  return <Page refresh={() => void orders.refetch()} refreshing={orders.isRefetching}>
    <Heading title={history ? "تاریخچهٔ درخواست‌ها" : user?.fullName ? "سلام، " + user.fullName : "درخواست‌های من"} />
    {status === "offline" ? <Notice message="آفلاین · درخواست‌های ذخیره‌شده را می‌توانید ببینید." /> : null}
    {!history ? <Action label="ثبت درخواست جدید" icon="add-circle-outline" onPress={() => router.push("/customer/new")} /> : null}
    {!history ? <Item title="صف ارسال" icon="cloud-upload-outline" onPress={() => router.push("/outbox")} /> : null}
    {orders.data?.cached ? <SnapshotNote savedAt={orders.data.savedAt} /> : null}
    {data ? <OrderRows orders={data} onSelect={(id) => router.push({ pathname: "/customer/orders/[id]", params: { id: String(id) } })} />
      : <LoadState error={orders.error} retry={() => void orders.refetch()} />}
    {!history ? <Item title="مرکز پشتیبانی" icon="headset-outline" onPress={() => router.push("/support-center")} /> : null}
  </Page>;
}

type OrderDraft = { serviceTypeId: number | null; description: string };
const newDraftKey = "order:new";

export function NewOrderScreen() {
  const router = useRouter();
  const { service } = useLocalSearchParams<{ service?: string }>();
  const session = useSession();
  const available = useConnectivity((value) => value.available);
  const catalog = useOrderCatalog();
  const [serviceTypeId, setService] = useState<number | null>(positiveId(service) || null);
  const [description, setDescription] = useState("");
  const [notice, setNotice] = useState("");
  const [storageError, setStorageError] = useState(false);
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const sending = useRef(false);
  const online = session.status === "verified" && available !== false;
  const scope = session.scope;
  const hasPrefill = positiveId(service) > 0;

  useEffect(() => {
    if (!scope) return;
    let active = true;
    void readMyDraft<OrderDraft>(scope, newDraftKey).then((draft) => {
      if (!active || !draft) return;
      if (!hasPrefill) setService(draft.serviceTypeId);
      setDescription(draft.description);
    }).catch(() => { if (active) setStorageError(true); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [scope, hasPrefill]);

  async function save(showNotice: boolean) {
    if (!scope || !ready || sending.current) return;
    if (showNotice) setNotice("");
    try {
      await writeMyDraft(scope, newDraftKey, { serviceTypeId, description });
      setStorageError(false);
      if (showNotice) setNotice("پیش‌نویس روی این دستگاه ذخیره شد.");
    } catch {
      setStorageError(true);
    }
  }

  async function submit() {
    if (!scope || sending.current) return;
    if (!serviceTypeId && !description.trim()) {
      setNotice("خدمت یا توضیح درخواست را وارد کنید.");
      return;
    }
    sending.current = true;
    setSubmitting(true);
    setNotice("");
    try {
      await queueOperation(scope, { kind: "order", serviceTypeId, description });
      router.replace("/outbox");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "ذخیرهٔ درخواست در صف انجام نشد.");
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  }

  return <Page>
    <Heading title="درخواست جدید" summary="نوع خدمت را انتخاب کنید و توضیح کوتاهی بنویسید." />
    {!online ? <Notice message="می‌توانید درخواست را در صف بگذارید تا پس از اتصال ارسال شود." /> : null}
    {catalog.data?.cached ? <SnapshotNote savedAt={catalog.data.savedAt} /> : null}
    {catalog.data ? <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
      <Action label="سفارشی" variant={serviceTypeId === null ? "primary" : "secondary"} onPress={() => setService(null)} disabled={!ready || submitting} />
      {catalog.data.value.map((row) => <Action key={row.id} label={row.name} variant={row.id === serviceTypeId ? "primary" : "secondary"}
        onPress={() => setService(row.id)} disabled={!ready || submitting} />)}
    </ScrollView> : <LoadState error={catalog.error} retry={() => void catalog.refetch()} />}
    <Field label="توضیحات" value={description} onChangeText={setDescription} onBlur={() => void save(false)}
      multiline maxLength={3000} editable={ready && !submitting} />
    {storageError ? <Notice message="پیش‌نویس روی دستگاه ذخیره نشد." warning /> : null}
    {notice ? <Notice message={notice} /> : null}
    <Action label="ذخیرهٔ پیش‌نویس" variant="secondary" onPress={() => void save(true)} disabled={!ready || submitting} icon="bookmark-outline" />
    <Action label="ثبت در صف ارسال" pending={submitting} disabled={!ready || !scope} onPress={() => void submit()} />
  </Page>;
}

export function confirmAction(title: string, message: string, run: () => void) {
  Alert.alert(title, message, [
    { text: "بازگشت", style: "cancel" },
    { text: "تأیید", onPress: run },
  ]);
}

export function OrderDetailsScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const orderId = positiveId(id);
  const scope = useSession((state) => state.scope);
  if (!orderId) return <Page><State title="شناسهٔ سفارش معتبر نیست" /></Page>;
  return <OrderDetail key={String(scope) + ":" + orderId} orderId={orderId} />;
}

function OrderDetail({ orderId }: { orderId: number }) {
  const router = useRouter();
  const session = useSession();
  const available = useConnectivity((value) => value.available);
  const order = useOrder(orderId);
  const row = order.data?.value;
  const chat = useOrderChat(orderId, !!row?.operatorId);
  const online = session.status === "verified" && available !== false;
  const invoice = useInvoice(orderId, online && !!row?.operatorId);
  const action = useOnlineAction();
  const [limit, setLimit] = useState(30);
  const [body, setBody] = useState("");
  const [reason, setReason] = useState("");
  const [composingComplaint, setComposingComplaint] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(false);
  const [preview, setPreview] = useState<number>();
  const [draftMessage, setDraftMessage] = useState("");
  const [queueing, setQueueing] = useState(false);
  const sending = useRef(false);
  const [ready, setReady] = useState(false);
  const scope = session.scope;
  const resource = "message:" + orderId;
  const user = session.user;
  const isParty = row?.customerId === user?.id || row?.operatorId === user?.id;
  const customer = user?.role === "customer" && row?.customerId === user.id;
  const editable = !!row?.operatorId && isParty && !chatLocked.has(row.status);

  useEffect(() => {
    if (!scope || !orderId) return;
    let active = true;
    void readMyDraft<string>(scope, resource).then((draft) => {
      if (active && draft) setBody(draft);
    }).catch(() => { if (active) setDraftMessage("پیش‌نویس محلی در دسترس نبود."); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [orderId, resource, scope]);

  function run(suffix: string, payload?: Record<string, unknown>, after?: () => void) {
    if (!online || action.isPending) return;
    action.mutate({ path: "/api/orders/" + orderId + "/" + suffix, body: payload }, { onSuccess: after });
  }

  async function saveMessage(showNotice = true) {
    if (!scope || !ready || sending.current) return;
    try {
      await writeMyDraft(scope, resource, body);
      if (showNotice) setDraftMessage("پیش‌نویس پیام ذخیره شد.");
    } catch {
      setDraftMessage("ذخیره پیش‌نویس انجام نشد.");
    }
  }

  async function send() {
    if (!scope || !body.trim() || !editable || sending.current) return;
    sending.current = true;
    setQueueing(true);
    try {
      await queueOperation(scope, { kind: "message", orderId, body });
      setBody("");
      setDraftMessage("پیام در صف ارسال قرار گرفت.");
    } catch (error) {
      setDraftMessage(error instanceof Error ? error.message : "ذخیرهٔ پیام در صف انجام نشد.");
    } finally {
      sending.current = false;
      setQueueing(false);
    }
  }

  if (!row) return <Page><LoadState error={order.error} retry={() => void order.refetch()} /></Page>;
  const history = [...new Map((chat.data?.value ?? []).map((message) => [message.id, message])).values()]
    .sort((previous, next) => previous.id - next.id);
  const canComplain = customer && ["accepted", "invoiced", "paid", "in_progress", "delivered", "completed"].includes(row.status);
  const invoiceData = online ? invoice.data?.value : undefined;
  const worksOrder = user?.id === row.operatorId && (user?.role === "operator" || user?.role === "institute_manager");

  return <Page refresh={() => { void order.refetch(); if (row.operatorId) void chat.refetch(); if (online && row.operatorId) void invoice.refetch(); }}
    refreshing={order.isRefetching || chat.isRefetching}>
    <Heading title={row.title} summary={"درخواست " + number(row.id) + " · " + (statusLabel[row.status] ?? "وضعیت نامشخص")} />
    {order.data?.cached ? <SnapshotNote savedAt={order.data.savedAt} /> : null}
    {online && row.description ? <Panel><Copy>{row.description}</Copy></Panel> : null}
    {invoiceData ? <Panel>
      <Copy variant="heading">فاکتور</Copy>
      {invoiceData.items.map((item) => <Copy key={item.id}>
        {item.title + " · " + number(item.quantity) + " × " + money(item.unitPrice)}
      </Copy>)}
      <Copy variant="heading">{money(invoiceData.amount)}</Copy>
      {customer && row.status === "invoiced" ? <Action label="پرداخت از کیف پول" pending={action.isPending}
        onPress={() => confirmAction("پرداخت فاکتور", "مبلغ " + money(invoiceData.amount) + " از کیف پول پرداخت شود؟", () => run("pay-from-wallet"))} /> : null}
    </Panel> : null}
    {online && worksOrder && ["accepted", "invoiced"].includes(row.status) ? editingInvoice ? <InvoiceEditor
      orderId={row.id} serviceTypeId={row.serviceTypeId} invoice={row.status === "invoiced" ? invoiceData : null}
      onClose={() => setEditingInvoice(false)} />
      : <Action label={row.status === "invoiced" ? "ویرایش فاکتور" : "صدور فاکتور"} variant="secondary"
        disabled={row.status === "invoiced" && !invoiceData} onPress={() => setEditingInvoice(true)} /> : null}
    {online && worksOrder && row.status === "invoiced" ? <Action label="مرجوع‌کردن فاکتور" variant="secondary" pending={action.isPending}
      onPress={() => confirmAction("مرجوع‌کردن فاکتور", "فاکتور در انتظار پرداخت مرجوع شود؟", () => run("invoice/cancel"))} /> : null}
    {online && worksOrder && ["accepted", "invoiced"].includes(row.status) ? <Action label="انصراف از انجام کار" variant="secondary" pending={action.isPending}
      onPress={() => confirmAction("انصراف از انجام کار", "از ادامه انجام این درخواست انصراف می‌دهید؟", () => run("withdraw"))} /> : null}
    {online && customer && row.status === "delivered" ? <Action label="تأیید نهایی تحویل" pending={action.isPending}
      onPress={() => confirmAction("تأیید تحویل", "با تأیید تحویل، آزادسازی وجه طبق قواعد سرور انجام می‌شود.", () => run("complete", {}))} /> : null}
    {online && customer && ["created", "accepted", "invoiced"].includes(row.status) ? <Action label="لغو درخواست" variant="danger" pending={action.isPending}
      onPress={() => confirmAction("لغو درخواست", "این درخواست لغو شود؟", () => run("cancel"))} /> : null}
    {online && !customer && row.operatorId === user?.id && ["paid", "in_progress"].includes(row.status) ? <Action label="ثبت تحویل" pending={action.isPending}
      onPress={() => confirmAction("تحویل درخواست", "آماده‌بودن نتیجه به مشتری اعلام شود؟", () => run("deliver", {}))} /> : null}
    {action.error ? <Notice message={action.error.message} warning /> : null}
    {row.operatorId ? <>
      <Copy variant="heading">گفتگو</Copy>
      {chat.data?.cached ? <SnapshotNote savedAt={chat.data.savedAt} /> : null}
      {history.length > limit ? <Action label="پیام‌های قبلی" variant="secondary" onPress={() => setLimit((current) => current + 30)} /> : null}
      {history.slice(-limit).map((message) => <Panel key={message.id} accent={message.senderId === user?.id}>
        <Copy>{message.kind === "file" ? "پیوست" : message.body}</Copy>
        <Copy variant="small" tone="muted">{(message.senderId === user?.id ? "شما · " : "") + date(message.createdAt)}</Copy>
        {online && message.kind === "file" ? preview === message.id ? <PrivatePreview id={message.id} orderId={orderId} resource="message" />
          : <Action label="پیش‌نمایش تصویر" variant="secondary" onPress={() => setPreview(message.id)} /> : null}
      </Panel>)}
      {!chat.data ? <LoadState error={chat.error} retry={() => void chat.refetch()} />
        : !history.length ? <State icon="chatbubble-outline" title="هنوز پیامی ثبت نشده است" /> : null}
      {editable && ready ? <Panel>
        <Field label="پیام" value={body} onChangeText={setBody} onBlur={() => void saveMessage(false)} multiline maxLength={3000} editable={!queueing} />
        {draftMessage ? <Notice message={draftMessage} /> : null}
        <Action label="ذخیرهٔ پیش‌نویس پیام" variant="secondary" onPress={() => void saveMessage()} disabled={queueing} />
        <Action label="ارسال پیام" icon="send-outline" disabled={!body.trim()}
          pending={queueing} onPress={() => void send()} />
        <Action label="وضعیت صف ارسال" variant="secondary" onPress={() => router.push("/outbox")} />
      </Panel> : null}
    </> : <State title="گفتگو بعد از پذیرش درخواست در دسترس است" icon="chatbubble-outline" />}
    {canComplain && online ? composingComplaint ? <Panel>
      <Field label="علت شکایت" value={reason} onChangeText={setReason} multiline maxLength={1500} />
      <Action label="ثبت شکایت" variant="danger" pending={action.isPending} disabled={!reason.trim()}
        onPress={() => confirmAction("ثبت شکایت", "پرونده برای بررسی ثبت شود؟", () => run("complaint", { reason: reason.trim() }, () => {
          setReason("");
          setComposingComplaint(false);
          setDraftMessage("شکایت در سرور ثبت شد.");
        }))} />
    </Panel> : <Action label="ثبت شکایت" variant="secondary" onPress={() => setComposingComplaint(true)} /> : null}
  </Page>;
}

const styles = StyleSheet.create({ chips: { gap: 8, flexDirection: "row" } });
