import { useState } from "react";
import { useSession } from "@/auth/session";
import { date, asciiDigits, money, number, searchText } from "@/core/format";
import { statusLabel } from "@/features/orders/contracts";
import { confirmAction } from "@/features/orders/screens";
import { PrivatePreview } from "@/features/workspace/protected-image";
import { useAccountResource, useOnlineAction } from "@/features/workspace/repository";
import { Action, Copy, Field, Heading, Item, LoadState, Notice, Page, Panel, State } from "@/ui/native";

type OrderRow = { id: number; status: string; categoryName: string | null; customerId: number; amount: number; createdAt: string | null };
type Conversation = { id: number; orderId: number; orderTitle: string | null; orderStatus: string | null; customerName: string | null; lastMessageBody: string | null };
type TranscriptRow = { id: number; body: string; kind: string; senderName: string | null; createdAt: string | null };
type Complaint = { id: number; orderId: number; status: string; reason: string; defenseText: string | null; createdAt: string | null };

function Transcript({ path, orderId, previews = false }: { path: string; orderId: number; previews?: boolean }) {
  const result = useAccountResource<TranscriptRow[]>(path);
  const [selected, setSelected] = useState<number>();
  const [limit, setLimit] = useState(25);
  if (!result.data) return <LoadState error={result.error} retry={() => void result.refetch()} />;
  const rows = result.data.value;
  return <Panel>
    <Copy variant="heading">تاریخچهٔ گفتگو</Copy>
    {rows.length ? rows.slice(-limit).map((message) => <Panel key={message.id}>
      <Copy variant="small" tone="muted">{[message.senderName, date(message.createdAt)].filter(Boolean).join(" · ")}</Copy>
      <Copy>{message.body || (message.kind === "file" ? "پیوست" : "")}</Copy>
      {previews && message.kind === "file" ? selected === message.id
        ? <PrivatePreview id={message.id} orderId={orderId} resource="message" />
        : <Action label="پیش‌نمایش پیوست" variant="secondary" onPress={() => setSelected(message.id)} /> : null}
    </Panel>) : <State title="پیامی ثبت نشده است" />}
    {rows.length > limit ? <Action label="پیام‌های قبلی" variant="secondary" onPress={() => setLimit((value) => value + 25)} /> : null}
  </Panel>;
}

export function OrdersAdmin() {
  const result = useAccountResource<OrderRow[]>("/api/admin/orders");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<number>();
  const [limit, setLimit] = useState(25);
  const needle = searchText(query);
  const rows = result.data?.value.filter((row) =>
    searchText([row.id, row.categoryName, statusLabel[row.status]].join(" ")).includes(needle));
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    <Heading title="سفارش‌های سامانه" />
    <Field label="شناسه، خدمت یا وضعیت سفارش" value={query} onChangeText={(text) => { setQuery(text); setLimit(25); }} />
    {rows ? rows.length ? rows.slice(0, limit).map((row) => <Panel key={row.id}>
      <Item title={row.categoryName || "سفارش " + number(row.id)}
        summary={[statusLabel[row.status] ?? row.status, date(row.createdAt)].join(" · ")} meta={money(row.amount)}
        onPress={() => setSelected(selected === row.id ? undefined : row.id)} />
      {selected === row.id ? <Transcript path={"/api/admin/orders/" + row.id + "/chat"} orderId={row.id} previews /> : null}
    </Panel>) : <State title="سفارشی پیدا نشد" /> : <LoadState error={result.error} retry={() => void result.refetch()} />}
    {(rows?.length ?? 0) > limit ? <Action label="سفارش‌های بیشتر" variant="secondary" onPress={() => setLimit((value) => value + 25)} /> : null}
  </Page>;
}

export function ChatsAdmin() {
  const user = useSession((value) => value.user);
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [limit, setLimit] = useState(25);
  const [selected, setSelected] = useState<number>();
  const result = useAccountResource<Conversation[]>("/api/admin/conversations" + (submitted ? "?q=" + encodeURIComponent(submitted) : ""));
  const mayRead = user?.role === "admin" || user?.permissions.orders === true;
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    <Heading title="گفتگوهای سفارش" />
    <Field label="جست‌وجوی گفتگو" value={query} onChangeText={setQuery} onSubmitEditing={() => { setSubmitted(query.trim()); setLimit(25); }} />
    <Action label="جست‌وجو" variant="secondary" onPress={() => { setSubmitted(query.trim()); setLimit(25); }} />
    {result.data ? result.data.value.length ? result.data.value.slice(0, limit).map((row) => <Panel key={row.id}>
      <Item title={row.orderTitle || "سفارش " + number(row.orderId)} summary={row.customerName}
        meta={row.orderStatus ? statusLabel[row.orderStatus] : undefined}
        onPress={mayRead ? () => setSelected(selected === row.orderId ? undefined : row.orderId) : undefined} />
      {mayRead && selected === row.orderId ? <Transcript path={"/api/admin/orders/" + row.orderId + "/chat"} orderId={row.orderId} previews /> : null}
    </Panel>) : <State title="گفتگویی پیدا نشد" /> : <LoadState error={result.error} retry={() => void result.refetch()} />}
    {(result.data?.value.length ?? 0) > limit ? <Action label="گفتگوهای بیشتر" variant="secondary" onPress={() => setLimit((value) => value + 25)} /> : null}
  </Page>;
}

const caseStates: Record<string, string> = { open: "ثبت‌شده", under_review: "در حال بررسی", resolved: "رسیدگی‌شده", rejected: "ردشده" };

function CaseBody({ value }: { value: Complaint }) {
  return <>
    <Copy variant="heading">پروندهٔ {number(value.id)} · {caseStates[value.status] ?? value.status}</Copy>
    <Copy variant="small" tone="muted">سفارش {number(value.orderId)} · {date(value.createdAt)}</Copy>
    <Copy>{value.reason}</Copy>
    {value.defenseText ? <Panel><Copy variant="heading">دفاعیه</Copy><Copy>{value.defenseText}</Copy></Panel> : null}
  </>;
}

export function StaffComplaints() {
  const result = useAccountResource<Complaint[]>("/api/support/complaints");
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    <Heading title="شکایت‌های پشتیبانی" />
    {result.data ? result.data.value.length ? result.data.value.map((row) => <Panel key={row.id}><CaseBody value={row} /></Panel>)
      : <State title="پرونده‌ای ثبت نشده است" /> : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Page>;
}

type InvoiceItem = { invoiceItemId: number; title: string; total: number };
type Arbitration = Complaint & { orderTitle: string | null; orderStatus: string | null; verdict: string | null; invoiceItems: InvoiceItem[] };
type LineDecision = { verdict: "ok" | "disputed"; percent: string };
const arbitration = "/api/admin/arbitration";

function ArbitrationEditor({ record, close }: { record: Arbitration; close: () => void }) {
  const mutation = useOnlineAction();
  const [verdict, setVerdict] = useState("");
  const [note, setNote] = useState("");
  const [items, setItems] = useState<Record<number, LineDecision>>({});
  const valid = record.invoiceItems.length > 0 && record.invoiceItems.every(({ invoiceItemId }) => {
    const item = items[invoiceItemId];
    return item && /^\d{1,3}$/.test(asciiDigits(item.percent)) && Number(asciiDigits(item.percent)) <= 100;
  }) && verdict.trim().length > 0;
  return <Panel>
    <Copy variant="heading">صدور رأی</Copy>
    {record.invoiceItems.map(({ invoiceItemId, title, total }) => {
      const current = items[invoiceItemId];
      return <Panel key={invoiceItemId}>
        <Copy>{title + " · " + money(total)}</Copy>
        <Action label="درست انجام شده" variant={current?.verdict === "ok" ? "primary" : "secondary"}
          onPress={() => setItems((previous) => ({ ...previous, [invoiceItemId]: { verdict: "ok", percent: "100" } }))} />
        <Action label="مورد شکایت" variant={current?.verdict === "disputed" ? "primary" : "secondary"}
          onPress={() => setItems((previous) => ({ ...previous, [invoiceItemId]: { verdict: "disputed", percent: "" } }))} />
        {current?.verdict === "disputed" ? <Field label="درصد سهم اپراتور" ltr value={current.percent} keyboardType="number-pad" maxLength={3}
          onChangeText={(percent) => setItems((previous) => ({ ...previous, [invoiceItemId]: { verdict: "disputed", percent } }))} /> : null}
      </Panel>;
    })}
    <Field label="متن رأی طرفین" multiline value={verdict} onChangeText={setVerdict} maxLength={3000} />
    <Field label="یادداشت داخلی" multiline value={note} onChangeText={setNote} maxLength={3000} />
    {mutation.error ? <Notice message={mutation.error.message} warning /> : null}
    <Action label="ثبت رأی و اعمال تسویه" variant="danger" pending={mutation.isPending} disabled={!valid}
      onPress={() => confirmAction("ثبت نهایی رأی", "تسویهٔ پرونده مطابق رأی ثبت‌شده در سرور انجام می‌شود.", () => {
        mutation.mutate({ path: arbitration + "/" + record.id + "/decision", body: { verdict, note,
          items: record.invoiceItems.map(({ invoiceItemId }) => ({
            invoiceItemId, verdict: items[invoiceItemId]?.verdict, operatorPercent: Number(asciiDigits(items[invoiceItemId]?.percent ?? "")),
          })) } }, { onSuccess: close });
      })} />
    <Action label="بازگشت" variant="secondary" disabled={mutation.isPending} onPress={close} />
  </Panel>;
}

export function ArbitrationAdmin() {
  const cases = useAccountResource<Arbitration[]>(arbitration);
  const action = useOnlineAction();
  const [detail, setDetail] = useState<number>();
  const [edit, setEdit] = useState<number>();
  return <Page refresh={() => void cases.refetch()} refreshing={cases.isRefetching}>
    <Heading title="بازرسی و داوری" />
    {action.error ? <Notice message={action.error.message} warning /> : null}
    {cases.data ? cases.data.value.length ? cases.data.value.map((record) => {
      const active = record.status === "open" || record.status === "under_review";
      return <Panel key={record.id}>
        <CaseBody value={record} />
        {record.verdict ? <Copy>{record.verdict}</Copy> : null}
        <Action label="گفتگوی پرونده" variant="secondary" onPress={() => setDetail(detail === record.id ? undefined : record.id)} />
        {detail === record.id ? <Transcript path={arbitration + "/" + record.id + "/messages"} orderId={record.orderId} /> : null}
        {active ? <>
          {record.status === "open" ? <Action label="شروع بررسی" variant="secondary" pending={action.isPending}
            onPress={() => action.mutate({ path: arbitration + "/" + record.id + "/review", body: { action: "start" } })} /> : null}
          <Action label="رد پرونده" variant="danger" disabled={action.isPending} onPress={() => confirmAction("رد پرونده", "پرونده بسته می‌شود.",
            () => action.mutate({ path: arbitration + "/" + record.id + "/review", body: { action: "reject" } }))} />
          {record.invoiceItems.length ? edit === record.id ? <ArbitrationEditor record={record} close={() => setEdit(undefined)} />
            : <Action label="تنظیم رأی" variant="secondary" onPress={() => setEdit(record.id)} /> : null}
        </> : null}
      </Panel>;
    }) : <State title="پرونده‌ای در سامانه نیست" /> : <LoadState error={cases.error} retry={() => void cases.refetch()} />}
  </Page>;
}
