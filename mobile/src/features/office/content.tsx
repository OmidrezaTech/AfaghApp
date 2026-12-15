import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { number, positiveId } from "@/core/format";
import { confirmAction } from "@/features/orders/screens";
import { useAccountResource, useOnlineAction } from "@/features/workspace/repository";
import { Action, Copy, Heading, Item, LoadState, Notice, Page, Panel, State } from "@/ui/native";
import { CollectionContent, CollectionPage, Editor, type Entry, type FieldSpec } from "./editor";

const announcements = "/api/admin/announcements";
const posts = "/api/admin/blog";
const categories = posts + "/categories";
const rates = "/api/services/admin/types";
const rateItems = "/api/services/admin/items";
const cards = "/api/deposit-cards/admin";

export function AnnouncementsAdmin() {
  const fields: FieldSpec[] = [
    { key: "title", label: "عنوان", required: true },
    { key: "body", label: "متن اطلاعیه", kind: "long" },
    { key: "level", label: "سطح (info, success, warn, danger)", initial: "info" },
    { key: "link", label: "نشانی پیوند" },
    { key: "linkLabel", label: "متن پیوند" },
    { key: "sourceName", label: "نام منبع" },
    { key: "sourceUrl", label: "نشانی منبع" },
    { key: "isPublished", label: "انتشار", kind: "switch", initial: true },
    { key: "isPublic", label: "نمایش عمومی", kind: "switch", initial: true },
  ];
  return <CollectionPage title="اطلاعیه‌ها" path={announcements} createPath={announcements} updatePath={(id) => announcements + "/" + id}
    fields={fields} display="title" summary="body" />;
}

export function BlogAdmin() {
  const router = useRouter();
  const result = useAccountResource<(Entry & { title: string; excerpt: string; isPublished: boolean })[]>(posts);
  const action = useOnlineAction();
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    <Heading title="مدیریت وبلاگ" />
    <Action label="مقالهٔ تازه" icon="add-outline" onPress={() => router.push("/office/admin/blog/new")} />
    <Action label="دسته‌بندی‌ها" variant="secondary" onPress={() => router.push("/office/admin/blog/categories")} />
    {action.error ? <Notice message={action.error.message} warning /> : null}
    {result.data ? result.data.value.length ? result.data.value.map((post) => <Panel key={post.id}>
      <Item title={post.title} summary={post.excerpt} meta={post.isPublished ? "منتشرشده" : "پیش‌نویس"}
        onPress={() => router.push({ pathname: "/office/admin/blog/[id]", params: { id: String(post.id) } })} />
      <Action label={post.isPublished ? "برداشتن از انتشار" : "انتشار"} variant="secondary" disabled={action.isPending}
        onPress={() => confirmAction("وضعیت انتشار مقاله", post.title,
          () => action.mutate({ path: posts + "/" + post.id + "/publish", body: { isPublished: !post.isPublished } }))} />
      <Action label="حذف مقاله" variant="danger" disabled={action.isPending} onPress={() => confirmAction("حذف مقاله", post.title,
        () => action.mutate({ path: posts + "/" + post.id, method: "DELETE" }))} />
    </Panel>) : <State title="مقاله‌ای ثبت نشده است" /> : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Page>;
}

const articleFields: FieldSpec[] = [
  { key: "title", label: "عنوان", required: true },
  { key: "slug", label: "اسلاگ" },
  { key: "category", label: "دسته" },
  { key: "excerpt", label: "خلاصه", kind: "long" },
  { key: "body", label: "متن مقاله", kind: "long", required: true },
  { key: "seoTitle", label: "عنوان سئو" },
  { key: "seoDescription", label: "توضیح سئو", kind: "long" },
  { key: "isPublished", label: "منتشر شود", kind: "switch" },
];

export function BlogEdit({ create = false }: { create?: boolean }) {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const postId = positiveId(id);
  const path = create ? posts : posts + "/" + postId;
  const result = useAccountResource<Entry>(path, { enabled: !create && postId > 0 });
  const action = useOnlineAction();
  return <Page>
    <Heading title={create ? "مقالهٔ تازه" : "ویرایش مقاله"} />
    {action.error ? <Notice message={action.error.message} warning /> : null}
    {create || result.data ? <Editor fields={articleFields} initial={result.data?.value} pending={action.isPending}
      submit={(body) => action.mutate({ path, method: create ? "POST" : "PUT", body }, { onSuccess: () => router.replace("/office/admin/blog") })} />
      : postId ? <LoadState error={result.error} retry={() => void result.refetch()} /> : <State title="شناسهٔ مقاله معتبر نیست" />}
  </Page>;
}

export function BlogCategoryAdmin() {
  const fields: FieldSpec[] = [
    { key: "name", label: "نام دسته", required: true },
    { key: "slug", label: "اسلاگ" },
    { key: "description", label: "توضیح", kind: "long" },
    { key: "sortOrder", label: "ترتیب", kind: "number" },
    { key: "isActive", label: "فعال", kind: "switch", initial: true },
  ];
  return <CollectionPage title="دسته‌های وبلاگ" path={categories} createPath={categories} updatePath={(id) => categories + "/" + id}
    fields={fields} display="name" summary="description" />;
}

const rateFields: FieldSpec[] = [
  { key: "name", label: "نام خدمت", required: true },
  { key: "description", label: "توضیح", kind: "long" },
  { key: "sortOrder", label: "ترتیب", kind: "number", initial: 0 },
  { key: "isActive", label: "فعال", kind: "switch", initial: true },
];

export function RateAdmin() {
  const router = useRouter();
  return <CollectionPage title="نرخنامه" path={rates} createPath={rates} updatePath={(id) => rates + "/" + id}
    fields={rateFields} display="name" summary="description"
    onDetails={(id) => router.push({ pathname: "/office/admin/rate-card/[id]", params: { id: String(id) } })} />;
}

export function RateItemsAdmin() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const serviceTypeId = positiveId(id);
  const result = useAccountResource<(Entry & { name: string; items: Entry[] })[]>(rates, { enabled: serviceTypeId > 0 });
  const current = result.data?.value.find((type) => type.id === serviceTypeId);
  const fields: FieldSpec[] = [...rateFields, { key: "basePrice", label: "قیمت پایه به تومان", kind: "number", required: true, initial: 0 }];
  return <Page refresh={() => { if (serviceTypeId) void result.refetch(); }} refreshing={result.isRefetching}>
    <Heading title={current?.name ?? "اقلام نرخنامه"} />
    {current ? <CollectionContent rows={current.items} fields={fields} fixed={{ serviceTypeId }}
      createPath={rateItems} updatePath={(id) => rateItems + "/" + id} display="name" summary="description" />
      : !serviceTypeId || result.data ? <State title="نوع خدمت پیدا نشد" /> : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Page>;
}

export function DepositCardsAdmin() {
  const fields: FieldSpec[] = [
    { key: "title", label: "عنوان" },
    { key: "cardNumber", label: "شماره کارت", required: true },
    { key: "holder", label: "صاحب کارت", required: true },
    { key: "sheba", label: "شبا" },
    { key: "bankName", label: "بانک" },
    { key: "note", label: "توضیح", kind: "long" },
    { key: "isActive", label: "فعال", kind: "switch", initial: true },
    { key: "sortOrder", label: "ترتیب", kind: "number", initial: 0 },
  ];
  return <CollectionPage title="کارت‌های واریز" path={cards + "/all"} createPath={cards} updatePath={(id) => cards + "/" + id}
    fields={fields} display="title" summary="maskedNumber" />;
}

type SettingsEntry = { value: string; label: string; isSecret: boolean; hasValue: boolean };
type SmsStatus = { enabled?: boolean; configured?: boolean; otpResendMinutes?: number };

export function SettingsAdmin() {
  const result = useAccountResource<Record<string, SettingsEntry>>("/api/settings/all");
  const sms = useAccountResource<SmsStatus>("/api/settings/sms/melipayamak/status");
  const action = useOnlineAction();
  const [selected, setSelected] = useState<string>();
  const entry = selected ? result.data?.value[selected] : undefined;
  return <Page refresh={() => { void result.refetch(); void sms.refetch(); }} refreshing={result.isRefetching}>
    <Heading title="تنظیمات سامانه" />
    {sms.data ? <Panel><Copy variant="heading">وضعیت ملی‌پیامک</Copy>
      {sms.data.value.enabled !== undefined ? <Copy>{sms.data.value.enabled ? "ارسال فعال است" : "ارسال غیرفعال است"}</Copy> : null}
      {sms.data.value.otpResendMinutes ? <Copy>{"فاصله ارسال دوباره " + number(sms.data.value.otpResendMinutes) + " دقیقه"}</Copy> : null}
    </Panel> : null}
    {action.error ? <Notice message={action.error.message} warning /> : null}
    {selected && entry ? <Editor key={selected} fields={[{ key: "value", label: entry.label || selected, secure: entry.isSecret }]}
      initial={{ value: entry.isSecret ? "" : entry.value }} pending={action.isPending} cancel={() => setSelected(undefined)}
      submit={(body) => action.mutate({ path: "/api/settings", body: { key: selected, value: body.value } }, { onSuccess: () => setSelected(undefined) })} /> : null}
    {result.data ? Object.entries(result.data.value).map(([key, setting]) => <Item key={key} title={setting.label || key}
      summary={setting.isSecret ? (setting.hasValue ? "مقدار امن تنظیم شده" : "مقدار تنظیم نشده") : setting.value}
      onPress={() => { action.reset(); setSelected(key); }} />) : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Page>;
}
