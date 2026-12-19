import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSession } from "@/auth/session";
import { asciiDigits, date, money, number, positiveId, searchText, servicePrice, time } from "@/core/format";
import { useConnectivity } from "@/core/network";
import { fonts, persianInputStyle, persianTextAlignment, useColors } from "@/design-system/theme";
import { Action, Copy, Field, Heading, Item, LoadState, Notice, Page, Panel, SearchField, Skeleton, SnapshotNote, State } from "@/ui/native";
import { readMyDraft, useAccountResource, useOnlineAction, writeMyDraft } from "@/features/workspace/repository";
import { PrivatePreview } from "@/features/workspace/protected-image";
import { queueOperation } from "@/offline/outbox-runtime";
import { archived, chatLocked, statusLabel, type Order } from "./contracts";
import { InvoiceEditor } from "./invoice-editor";
import { useInvoice, useOrder, useOrderCatalog, useOrderChat, useOrdersList } from "./repository";

export function OrderRows({ orders, onSelect }: { orders: Order[]; onSelect: (id: number) => void }) {
  const [limit, setLimit] = useState(25);
  if (!orders.length) return <State icon="albums-outline" title="درخواستی در این بخش وجود ندارد" />;
  return <>
    {orders.slice(0, limit).map((order) => <OrderRow key={order.id} order={order} onSelect={onSelect} />)}
    {orders.length > limit ? <Action variant="secondary" label="درخواست‌های بیشتر" onPress={() => setLimit((value) => value + 25)} /> : null}
  </>;
}

function OrderRow({ order, onSelect }: { order: Order; onSelect: (id: number) => void }) {
  return <Item title={order.title} icon="receipt-outline"
    summary={"درخواست " + number(order.id) + " · " + (statusLabel[order.status] ?? "وضعیت نامشخص")}
    meta={date(order.createdAt)} onPress={() => onSelect(order.id)} />;
}

export function OrdersScreen({ history = false }: { history?: boolean }) {
  const router = useRouter();
  const colors = useColors();
  const status = useSession((state) => state.status);
  const orders = useOrdersList();
  const rows = orders.data?.value;
  const [archive, setArchive] = useState(history);
  const [search, setSearch] = useState("");
  const query = useDeferredValue(searchText(search).replace(/^#/, ""));
  const { activeRows, archivedRows } = useMemo(() => ({
    activeRows: (rows ?? []).filter((row) => !archived.has(row.status)),
    archivedRows: (rows ?? []).filter((row) => archived.has(row.status)),
  }), [rows]);
  const data = useMemo(() => (archive ? archivedRows : activeRows).filter((row) => !query
    || searchText(row.title).includes(query) || String(row.id).includes(query)), [archive, archivedRows, activeRows, query]);

  return <View style={[styles.dashboardPage, { backgroundColor: colors.background }]}>
    <View style={[styles.dashboardCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <FlashList data={data} keyExtractor={(row) => String(row.id)} contentContainerStyle={styles.dashboardList}
        onRefresh={() => void orders.refetch()} refreshing={orders.isRefetching}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={<View style={styles.dashboardHeader}>
          <View style={styles.spread}>
            <Copy variant="title" accessibilityRole="header" style={styles.dashboardTitle}>درخواست‌های من</Copy>
            <View style={[styles.count, { borderColor: colors.border }]}><Copy variant="small" tone="muted">{number(rows?.length ?? 0)}</Copy></View>
          </View>
          <View style={[styles.segmented, { backgroundColor: colors.alt, borderColor: colors.border }]}>
            {([false, true] as const).map((value) => <Pressable key={String(value)} accessibilityRole="tab" accessibilityState={{ selected: archive === value }}
              onPress={() => setArchive(value)} style={[styles.segment, archive === value && { backgroundColor: colors.surface }]}>
              <Copy tone={archive === value ? "brand" : "muted"} style={styles.segmentText}>
                {value ? `آرشیو (${number(archivedRows.length)})` : `در جریان (${number(activeRows.length)})`}
              </Copy>
            </Pressable>)}
          </View>
          <SearchField label="جستجو در درخواست‌ها" value={search} onChangeText={setSearch} placeholder="جستجوی نام خدمت یا شمارهٔ درخواست…" />
          {status === "offline" ? <Notice message="آفلاین · درخواست‌های ذخیره‌شده را می‌توانید ببینید." /> : null}
          {orders.data?.cached ? <SnapshotNote savedAt={orders.data.savedAt} /> : null}
        </View>}
        ListEmptyComponent={rows ? <State icon="albums-outline" title={query ? "درخواستی با این عبارت پیدا نشد" : "درخواستی در این بخش وجود ندارد"} />
          : <LoadState error={orders.error} retry={() => void orders.refetch()} />}
        renderItem={({ item }) => <CustomerOrderRow order={item} onPress={() => router.push({ pathname: "/customer/orders/[id]", params: { id: String(item.id) } })} />} />
    </View>
  </View>;
}

function CustomerOrderRow({ order, onPress }: { order: Order; onPress: () => void }) {
  const colors = useColors();
  return <Pressable accessibilityRole="button" onPress={onPress} style={[styles.request, { borderColor: colors.border }]}>
    <View style={[styles.requestIcon, { backgroundColor: colors.alt }]}>
      <Ionicons name="receipt-outline" size={19} color={colors.brand} />
    </View>
    <View style={styles.requestCopy}>
      <Copy variant="heading" numberOfLines={2}>{order.title}</Copy>
      <Copy variant="small" tone="muted">{order.operatorName || (order.status === "created" ? "در انتظار پذیرش متخصص" : "")} {`شمارهٔ ${number(order.id)}`}</Copy>
      {order.createdAt ? <Copy variant="small" tone="muted">{date(order.createdAt)}</Copy> : null}
      {typeof order.amount === "number" && order.amount > 0 ? <Copy>{money(order.amount)}</Copy> :
        ["created", "accepted"].includes(order.status) ? <Copy>در انتظار فاکتور</Copy> : null}
    </View>
    <View style={[styles.statusTag, { backgroundColor: colors.alt }]}>
      <Copy variant="small" tone="brand" style={styles.tagText}>{statusLabel[order.status] ?? "وضعیت نامشخص"}</Copy>
    </View>
  </Pressable>;
}

type OrderDraft = { serviceTypeId: number | null; itemId?: number; description: string };
const newDraftKey = "order:new";
type OrderingProfile = { fullName: string; nationalId: string | null; profileComplete: boolean };

function RequiredProfile({ profile }: { profile: OrderingProfile }) {
  const update = useOnlineAction<OrderingProfile>();
  const [name, setName] = useState(profile.fullName);
  const [nationalId, setNationalId] = useState("");
  const normalizedId = asciiDigits(nationalId).trim();
  return <Panel accent>
    <Heading title="تکمیل اطلاعات مشتری" summary="سرور برای ثبت درخواست به نام و کد ملی نیاز دارد." />
    <Field label="نام و نام خانوادگی" value={name} onChangeText={setName} maxLength={120} editable={!update.isPending} />
    {!profile.nationalId ? <Field label="کد ملی" value={nationalId} onChangeText={setNationalId} maxLength={10} ltr
      keyboardType="number-pad" editable={!update.isPending} /> : null}
    {update.error ? <Notice message={update.error.message} warning /> : null}
    <Action label="ذخیرهٔ اطلاعات مشتری" pending={update.isPending} disabled={!name.trim() || (!profile.nationalId && !/^\d{10}$/.test(normalizedId))}
      onPress={() => update.mutate({ path: "/api/users/me", method: "PATCH", body: {
        fullName: name.trim(), ...(profile.nationalId ? {} : { nationalId: normalizedId }),
      } })} />
  </Panel>;
}

export function NewOrderScreen() {
  const { service, item } = useLocalSearchParams<{ service?: string; item?: string }>();
  const scope = useSession((state) => state.scope);
  const serviceId = positiveId(service);
  const itemId = positiveId(item);
  return <OrderForm key={`${scope}:${serviceId}:${itemId}`} serviceId={serviceId} initialItem={itemId} />;
}

function OrderForm({ serviceId, initialItem }: { serviceId: number; initialItem: number }) {
  const router = useRouter();
  const colors = useColors();
  const session = useSession();
  const available = useConnectivity((value) => value.available);
  const catalog = useOrderCatalog();
  const [serviceTypeId, setService] = useState<number | null>(serviceId || null);
  const [itemId, setItemId] = useState(initialItem);
  const [description, setDescription] = useState("");
  const [notice, setNotice] = useState("");
  const [storageError, setStorageError] = useState(false);
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState("");
  const [chooseCategory, setChooseCategory] = useState(!serviceId);
  const sending = useRef(false);
  const online = session.status === "verified" && available !== false;
  const scope = session.scope;
  const profile = useAccountResource<OrderingProfile>("/api/users/me", { enabled: online });
  const categories = catalog.data?.value;
  const selection = categories?.find((row) => row.id === serviceTypeId);
  const selectedItem = itemId ? selection?.items.find((row) => row.id === itemId) : undefined;
  const query = useDeferredValue(searchText(search));
  const matchingCategories = useMemo(() => (categories ?? []).filter((row) => !query
    || searchText(`${row.name} ${row.items.map((item) => item.name).join(" ")}`).includes(query)), [categories, query]);
  const unavailableSelection = !!serviceTypeId && !!categories && (!selection || (!!itemId && !selectedItem));
  const cannotSubmit = !ready || !scope || unavailableSelection || (!!serviceTypeId && !selection)
    || (online && (profile.data?.value.profileComplete !== true || (catalog.data?.cached === true && !!serviceTypeId)));
  const itemLine = selectedItem ? "خدمت انتخابی: " + selectedItem.name : "";
  const descriptionLimit = Math.max(0, 3000 - (itemLine ? itemLine.length + 1 : 0));

  useEffect(() => {
    if (!scope) return;
    let active = true;
    void readMyDraft<OrderDraft>(scope, newDraftKey).then((draft) => {
      if (!active || !draft) return;
      if (!serviceId) {
        setService(draft.serviceTypeId);
        setItemId(draft.itemId ?? 0);
        setDescription(draft.description);
      } else if (draft.serviceTypeId === serviceId && (draft.itemId ?? 0) === initialItem) {
        setDescription(draft.description);
      }
    }).catch(() => { if (active) setStorageError(true); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [scope, serviceId, initialItem]);

  async function save(showNotice: boolean) {
    if (!scope || !ready || sending.current) return;
    if (showNotice) setNotice("");
    try {
      await writeMyDraft(scope, newDraftKey, { serviceTypeId, itemId, description });
      setStorageError(false);
      if (showNotice) setNotice("پیش‌نویس روی این دستگاه ذخیره شد.");
    } catch {
      setStorageError(true);
    }
  }

  async function submit() {
    if (!scope || sending.current || cannotSubmit) return;
    if (!serviceTypeId && !description.trim()) {
      setNotice("خدمت یا توضیح درخواست را وارد کنید.");
      return;
    }
    sending.current = true;
    setSubmitting(true);
    setNotice("");
    try {
      const requestText = [itemLine, description.trim()].filter(Boolean).join("\n");
      if (requestText.length > 3000) throw new Error("توضیحات از ظرفیت فرم بیشتر است.");
      const operationId = await queueOperation(scope, { kind: "order", serviceTypeId, description: requestText });
      if (scope === useSession.getState().scope) {
        router.replace(online ? { pathname: "/outbox", params: { orderOperation: operationId } } : "/outbox");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "ذخیرهٔ درخواست در صف انجام نشد.");
      sending.current = false;
      setSubmitting(false);
    }
  }

  return <Page refresh={() => { void catalog.refetch(); if (online) void profile.refetch(); }} refreshing={catalog.isRefetching || profile.isRefetching}>
    <Copy tone="muted">خدمت موردنیازتان را انتخاب کنید؛ جزئیات را در گفتگو با اپراتور هماهنگ می‌کنید.</Copy>
    {!online ? <Notice message="می‌توانید درخواست را در صف بگذارید تا پس از اتصال ارسال شود." /> : null}
    {catalog.data?.cached ? <SnapshotNote savedAt={catalog.data.savedAt} /> : null}
    {catalog.data ? chooseCategory || unavailableSelection ? <>
      <SearchField label="جستجو در خدمات" value={search} onChangeText={setSearch} placeholder="جستجو در خدمات؛ مثلاً مالیات یا خودرو" />
      <Copy variant="small" tone="muted">{number(matchingCategories.length)} دسته خدمت در دسترس</Copy>
      {matchingCategories.map((row) => <Pressable key={row.id} accessibilityRole="radio" accessibilityState={{ checked: row.id === serviceTypeId, disabled: !ready || submitting }}
        disabled={!ready || submitting} onPress={() => { setService(row.id); setItemId(0); setChooseCategory(false); }}
        style={[styles.category, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <View style={[styles.requestIcon, { backgroundColor: colors.alt }]}><Ionicons name="briefcase-outline" size={19} color={colors.brand} /></View>
        <View style={styles.requestCopy}>
          <Copy variant="heading">{row.name}</Copy>
          <Copy tone="muted" variant="small" numberOfLines={2}>{row.items.slice(0, 3).map((item) => item.name).join("، ")}</Copy>
        </View>
        <Ionicons name={row.id === serviceTypeId ? "radio-button-on-outline" : "radio-button-off-outline"} size={22} color={row.id === serviceTypeId ? colors.brand : colors.muted} />
      </Pressable>)}
      {!matchingCategories.length ? <State title="خدمتی پیدا نشد" icon="search-outline" /> : null}
      <Action label="درخواست سفارشی" variant="secondary" onPress={() => { setService(null); setItemId(0); setChooseCategory(false); }} disabled={!ready || submitting} />
    </> : <Item title={selection?.name ?? "درخواست سفارشی"} summary="تغییر خدمت" icon="briefcase-outline" onPress={() => setChooseCategory(true)} />
      : <LoadState error={catalog.error} retry={() => void catalog.refetch()} />}
    {unavailableSelection ? <Notice message="خدمت انتخاب‌شده در کاتالوگ فعلی نیست. دوباره انتخاب کنید." warning /> : null}
    {!chooseCategory && selection?.items.length ? <Panel>
      <Copy variant="heading">ریزخدمت</Copy>
      <Action label="درخواست کلی این دسته" variant={!itemId ? "primary" : "secondary"} disabled={!ready || submitting} onPress={() => setItemId(0)} />
      {selection.items.map((row) => <Action key={row.id} label={`${row.name} · ${servicePrice(row.basePrice)}`}
        variant={itemId === row.id ? "primary" : "secondary"} disabled={!ready || submitting} onPress={() => setItemId(row.id)} />)}
    </Panel> : null}
    <Field label="توضیحات" value={description} onChangeText={setDescription} onBlur={() => void save(false)}
      multiline maxLength={descriptionLimit} editable={ready && !submitting} />
    {online && !profile.data ? <LoadState error={profile.error} retry={() => void profile.refetch()} /> : null}
    {online && profile.data && !profile.data.value.profileComplete ? <RequiredProfile profile={profile.data.value} /> : null}
    {storageError ? <Notice message="پیش‌نویس روی دستگاه ذخیره نشد." warning /> : null}
    {notice ? <Notice message={notice} /> : null}
    <Action label="ذخیرهٔ پیش‌نویس" variant="secondary" onPress={() => void save(true)} disabled={!ready || submitting} icon="bookmark-outline" />
    <Action label={online ? "ثبت درخواست" : "ثبت در صف ارسال"} pending={submitting} disabled={cannotSubmit} onPress={() => void submit()} />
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
  const colors = useColors();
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
  const [tools, setTools] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [search, setSearch] = useState("");
  const messageList = useRef<ScrollView>(null);
  const followLatest = useRef(true);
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
      followLatest.current = true;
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
  const counterparty = customer ? row.operatorName : row.customerName;
  const counterpartyOnline = customer ? row.operatorOnline : row.customerOnline;
  const messageQuery = searchText(search);
  const visibleMessages = history.slice(-limit).filter((message) => !messageQuery
    || searchText(message.kind === "file" ? "پیوست" : message.body).includes(messageQuery));
  const orderStatus = `درخواست ${number(row.id)} · ${statusLabel[row.status] ?? "وضعیت نامشخص"}`;

  return <View style={[styles.flex, { backgroundColor: colors.background }]}>
    {row.operatorId ? <View style={[styles.contactBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.avatar, { backgroundColor: colors.alt }]}>
        {counterparty ? <Copy tone="brand" style={styles.strong}>{counterparty.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("")}</Copy>
          : <Ionicons name="person-outline" size={18} color={colors.brand} />}
      </View>
      <View style={styles.requestCopy}>
        <Copy variant="heading">{counterparty || (customer ? "اپراتور سفارش" : "مشتری سفارش")}</Copy>
        <Copy variant="small" tone="muted" style={counterpartyOnline && styles.online}>{counterpartyOnline === undefined ? "گفتگوی سفارش" : counterpartyOnline ? "آنلاین" : "آفلاین"}</Copy>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="جستجو در پیام‌ها" accessibilityState={{ expanded: showSearch }}
        onPress={() => { setShowSearch(!showSearch); if (showSearch) setSearch(""); }} style={styles.chatIconButton}>
        <Ionicons name="search-outline" size={20} color={colors.muted} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="عملیات سفارش" accessibilityState={{ expanded: tools }}
        onPress={() => setTools(!tools)} style={styles.chatIconButton}>
        <Ionicons name="ellipsis-horizontal" size={20} color={colors.muted} />
      </Pressable>
    </View> : null}
    <View style={[styles.orderStrip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.spread}>
        <View style={[styles.stripIcon, { backgroundColor: colors.alt }]}><Ionicons name="briefcase-outline" size={17} color={colors.brand} /></View>
        <View style={styles.requestCopy}><Copy style={styles.strong}>{row.title}</Copy><Copy variant="small" tone="muted">{orderStatus}</Copy></View>
        {!row.operatorId && online && customer && row.status === "created" ? <Pressable accessibilityRole="button" accessibilityLabel="عملیات سفارش"
          accessibilityState={{ expanded: tools }} onPress={() => setTools(!tools)} style={styles.chatIconButton}>
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.muted} />
        </Pressable> : null}
      </View>
      {canComplain && online ? <Pressable accessibilityRole="button" onPress={() => setComposingComplaint(!composingComplaint)} style={[styles.complaintLink, { borderColor: colors.border }]}>
        <Ionicons name="flag-outline" size={14} color={colors.text} /><Copy variant="small" style={styles.strong}>شکایت</Copy>
      </Pressable> : null}
      {showSearch ? <SearchField label="جستجو در پیام‌ها" value={search} onChangeText={setSearch} /> : null}
    </View>
    <ScrollView ref={messageList} keyboardShouldPersistTaps="handled" style={styles.flex} contentContainerStyle={styles.thread}
      onContentSizeChange={() => { if (followLatest.current && !composingComplaint && !tools && !showSearch) messageList.current?.scrollToEnd({ animated: false }); }}
      onScroll={(event) => {
        const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
        followLatest.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - 70;
      }} scrollEventThrottle={64}
      refreshControl={<RefreshControl colors={[colors.brand]} refreshing={order.isRefetching || chat.isRefetching}
        onRefresh={() => { void order.refetch(); if (row.operatorId) void chat.refetch(); if (online && row.operatorId) void invoice.refetch(); }} />}>
    {order.data?.cached ? <SnapshotNote savedAt={order.data.savedAt} /> : null}
    {online && row.description ? <Panel><Copy variant="small" tone="muted">شرح درخواست</Copy><Copy>{row.description}</Copy></Panel> : null}
    {tools ? <Panel>
      <Copy variant="heading">عملیات سفارش</Copy>
      {editable && ready ? <Action label="ذخیرهٔ پیش‌نویس پیام" variant="secondary" onPress={() => void saveMessage()} disabled={queueing} /> : null}
      <Action label="وضعیت صف ارسال" variant="secondary" onPress={() => router.push("/outbox")} />
      {online && customer && ["created", "accepted", "invoiced"].includes(row.status) ? <Action label="لغو درخواست" variant="danger" pending={action.isPending}
        onPress={() => confirmAction("لغو درخواست", "این درخواست لغو شود؟", () => run("cancel"))} /> : null}
      {online && worksOrder && ["accepted", "invoiced"].includes(row.status) ? <Action label="انصراف از انجام کار" variant="secondary" pending={action.isPending}
        onPress={() => confirmAction("انصراف از انجام کار", "از ادامه انجام این درخواست انصراف می‌دهید؟", () => run("withdraw"))} /> : null}
    </Panel> : null}
    {composingComplaint && canComplain && online ? <Panel>
      <Field label="علت شکایت" value={reason} onChangeText={setReason} multiline maxLength={1500} />
      <Action label="ثبت شکایت" variant="danger" pending={action.isPending} disabled={!reason.trim()}
        onPress={() => confirmAction("ثبت شکایت", "پرونده برای بررسی ثبت شود؟", () => run("complaint", { reason: reason.trim() }, () => {
          setReason("");
          setComposingComplaint(false);
          setDraftMessage("شکایت در سرور ثبت شد.");
        }))} />
    </Panel> : null}
    {row.operatorId ? <>
      {chat.data?.cached ? <SnapshotNote savedAt={chat.data.savedAt} /> : null}
      {history.length > limit ? <Action label="پیام‌های قبلی" variant="secondary" onPress={() => { followLatest.current = false; setLimit((current) => current + 30); }} /> : null}
      {visibleMessages.map((message, index) => {
        const mine = message.senderId === user?.id;
        const day = date(message.createdAt);
        const previous = index > 0 ? date(visibleMessages[index - 1]?.createdAt) : null;
        return <View key={message.id} style={styles.messageGroup}>
          {message.createdAt && day !== previous ? <View style={[styles.datePill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Copy variant="small" tone="muted">{day}</Copy>
          </View> : null}
          <View style={[styles.bubble, mine ? styles.mine : styles.theirs, { backgroundColor: mine ? colors.brand : colors.surface, borderColor: mine ? colors.brand : colors.border }]}>
            <Copy tone={mine ? "onBrand" : "text"}>{message.kind === "file" ? "پیوست" : message.body}</Copy>
            {message.createdAt ? <Copy variant="small" tone={mine ? "onBrand" : "muted"} style={styles.messageTime}>{time(message.createdAt)}</Copy> : null}
            {online && message.kind === "file" ? preview === message.id ? <PrivatePreview id={message.id} orderId={orderId} resource="message" />
              : <Action label="پیش‌نمایش تصویر" variant="secondary" onPress={() => setPreview(message.id)} /> : null}
          </View>
        </View>;
      })}
      {!chat.data ? <LoadState error={chat.error} retry={() => void chat.refetch()} />
        : !visibleMessages.length ? <State icon="chatbubble-outline" title={messageQuery ? "پیامی با این عبارت پیدا نشد" : "هنوز پیامی ثبت نشده است"} /> : null}
    </> : <State title="گفتگو بعد از پذیرش درخواست در دسترس است" icon="chatbubble-outline" />}
    {online && row.operatorId && invoice.error ? <State title="دریافت فاکتور انجام نشد" description={invoice.error.message} retry={() => void invoice.refetch()} /> : null}
    {online && row.operatorId && invoice.isPending ? <Skeleton /> : null}
    {invoiceData ? <Panel>
      <Copy variant="small" tone="brand" style={styles.strong}>فاکتور</Copy>
      {invoiceData.note ? <Copy>{invoiceData.note}</Copy> : null}
      {invoiceData.items.map((item) => <View key={item.id} style={styles.spread}>
        <Copy style={[styles.requestCopy, styles.strong]}>{item.title}{item.quantity > 1 ? ` × ${number(item.quantity)}` : ""}</Copy>
        <Copy>{money(item.total ?? item.unitPrice * item.quantity)}</Copy>
      </View>)}
      <View style={[styles.invoiceTotal, { borderColor: colors.border }]}>
        <Copy style={styles.strong}>مبلغ این فاکتور</Copy><Copy tone="brand" variant="heading">{money(invoiceData.amount)}</Copy>
      </View>
    </Panel> : null}
    {invoiceData && customer && row.status === "invoiced" ? <Panel>
      <Copy variant="small" tone="brand" style={styles.strong}>پرداخت</Copy>
      <View style={styles.spread}><Copy>مبلغ قابل پرداخت</Copy><Copy tone="brand" style={styles.strong}>{money(invoiceData.amount)}</Copy></View>
      <Action label="پرداخت از کیف پول" icon="wallet-outline" pending={action.isPending}
        onPress={() => confirmAction("پرداخت فاکتور", "مبلغ " + money(invoiceData.amount) + " از کیف پول پرداخت شود؟", () => run("pay-from-wallet"))} />
    </Panel> : null}
    {online && worksOrder && ["accepted", "invoiced"].includes(row.status) ? editingInvoice ? <InvoiceEditor
      orderId={row.id} serviceTypeId={row.serviceTypeId} invoice={row.status === "invoiced" ? invoiceData : null}
      onClose={() => setEditingInvoice(false)} />
      : <Action label={row.status === "invoiced" ? "ویرایش فاکتور" : "صدور فاکتور"} variant="secondary"
        disabled={row.status === "invoiced" && !invoiceData} onPress={() => setEditingInvoice(true)} /> : null}
    {online && worksOrder && row.status === "invoiced" ? <Action label="مرجوع‌کردن فاکتور" variant="secondary" pending={action.isPending}
      onPress={() => confirmAction("مرجوع‌کردن فاکتور", "فاکتور در انتظار پرداخت مرجوع شود؟", () => run("invoice/cancel"))} /> : null}
    {online && customer && row.status === "delivered" ? <Action label="تأیید نهایی تحویل" pending={action.isPending}
      onPress={() => confirmAction("تأیید تحویل", "با تأیید تحویل، آزادسازی وجه طبق قواعد سرور انجام می‌شود.", () => run("complete", {}))} /> : null}
    {online && !customer && row.operatorId === user?.id && ["paid", "in_progress"].includes(row.status) ? <Action label="ثبت تحویل" pending={action.isPending}
      onPress={() => confirmAction("تحویل درخواست", "آماده‌بودن نتیجه به مشتری اعلام شود؟", () => run("deliver", {}))} /> : null}
    {action.error ? <Notice message={action.error.message} warning /> : null}
    </ScrollView>
    {editable && ready ? <View style={[styles.composerFrame, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {draftMessage ? <Copy variant="small" tone="muted" accessibilityLiveRegion="polite">{draftMessage}</Copy> : null}
      <View style={[styles.composer, { backgroundColor: colors.background, borderColor: colors.border }]}>
        <TextInput accessibilityLabel="پیام" placeholder="پیام خود را بنویسید…" placeholderTextColor={colors.placeholder}
          value={body} onChangeText={setBody} onBlur={() => void saveMessage(false)} multiline maxLength={3000} editable={!queueing}
          style={[styles.composeInput, { color: colors.text }]} />
        <Pressable accessibilityLabel="ارسال پیام" accessibilityRole="button" accessibilityState={{ disabled: !body.trim() || queueing, busy: queueing }}
          disabled={!body.trim() || queueing} onPress={() => void send()} style={[styles.sendButton, { backgroundColor: body.trim() ? colors.brand : colors.border }]}>
          {queueing ? <ActivityIndicator size="small" color={colors.onBrand} /> : <Ionicons name="paper-plane-outline" size={18} color={body.trim() ? colors.onBrand : colors.muted} />}
        </Pressable>
      </View>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, direction: "rtl" },
  strong: { fontFamily: fonts.strong },
  online: { color: "#087660" },
  spread: { direction: "rtl", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  dashboardPage: { flex: 1, direction: "rtl", paddingHorizontal: 16, paddingTop: 24 },
  dashboardCard: { flex: 1, borderWidth: 1, borderRadius: 16, overflow: "hidden" },
  dashboardList: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 10 },
  dashboardHeader: { gap: 12, marginBottom: 12 },
  dashboardTitle: { fontSize: 20 },
  count: { minWidth: 35, minHeight: 34, borderWidth: 1, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  segmented: { direction: "rtl", flexDirection: "row", borderWidth: 1, borderRadius: 12, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 45, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  segmentText: { fontFamily: fonts.strong },
  request: { direction: "rtl", flexDirection: "row", alignItems: "flex-start", borderBottomWidth: 1, gap: 9, minHeight: 121, paddingVertical: 19 },
  requestCopy: { flex: 1, gap: 4 },
  requestIcon: { width: 43, height: 43, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  statusTag: { borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2, alignSelf: "flex-start", maxWidth: "30%" },
  tagText: { fontSize: 10, lineHeight: 18 },
  category: { direction: "rtl", flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 15, padding: 14, minHeight: 82, gap: 11 },
  contactBar: { direction: "rtl", flexDirection: "row", alignItems: "center", borderBottomWidth: 1, gap: 9, minHeight: 68, paddingHorizontal: 12 },
  chatIconButton: { width: 42, height: 48, alignItems: "center", justifyContent: "center" },
  avatar: { width: 39, height: 39, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  orderStrip: { borderBottomWidth: 1, paddingHorizontal: 16, paddingVertical: 9, gap: 6, direction: "rtl" },
  stripIcon: { width: 30, height: 30, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  complaintLink: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 5, minHeight: 38, borderWidth: 1, borderRadius: 8, paddingHorizontal: 9 },
  thread: { flexGrow: 1, justifyContent: "flex-end", padding: 14, gap: 11 },
  messageGroup: { gap: 10, direction: "rtl" },
  datePill: { alignSelf: "center", paddingHorizontal: 12, paddingVertical: 3, borderWidth: 1, borderRadius: 18 },
  bubble: { maxWidth: "86%", borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9, gap: 4 },
  mine: { alignSelf: "flex-start", borderBottomStartRadius: 4 },
  theirs: { alignSelf: "flex-end", borderBottomEndRadius: 4 },
  messageTime: { textAlign: persianTextAlignment.end, opacity: 0.75 },
  invoiceTotal: { direction: "rtl", flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, paddingTop: 9, marginTop: 5, gap: 6 },
  composerFrame: { borderTopWidth: 1, paddingVertical: 10, paddingHorizontal: 11, gap: 4 },
  composer: { direction: "rtl", flexDirection: "row", alignItems: "flex-end", borderRadius: 16, borderWidth: 1, padding: 6, gap: 7 },
  composeInput: { ...persianInputStyle, flex: 1, fontFamily: fonts.body, fontSize: 15, minHeight: 44, maxHeight: 112, paddingHorizontal: 8, paddingVertical: 10, textAlignVertical: "center" },
  sendButton: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
