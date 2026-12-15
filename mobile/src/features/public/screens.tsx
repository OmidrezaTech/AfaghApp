import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useDeferredValue, useState } from "react";
import { Linking, RefreshControl, StyleSheet, View } from "react-native";
import { publicLink } from "@/api/config";
import { useSession } from "@/auth/session";
import { date, money, number, searchText } from "@/core/format";
import { useColors } from "@/design-system/theme";
import { Action, BrandMark, Copy, Field, Heading, Item, LoadState, Notice, Page, Panel, SnapshotNote, State } from "@/ui/native";
import {
  useAnnouncements, useArticle, useArticles, useCategories, useService, useServices, useSite,
  type Article,
} from "./repository";

function useSlug() {
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  return typeof slug === "string" && slug.length <= 160 ? slug : "";
}

function External({ label, link }: { label: string; link: string }) {
  const [failed, setFailed] = useState(false);
  return <>
    <Action label={label} variant="secondary" icon="open-outline" onPress={() => {
      setFailed(false);
      void Linking.openURL(link).catch(() => setFailed(true));
    }} />
    {failed ? <Notice message="باز کردن پیوند در این دستگاه ممکن نبود." warning /> : null}
  </>;
}

export function ServicesScreen() {
  const router = useRouter();
  const colors = useColors();
  const services = useServices();
  const [query, setQuery] = useState("");
  const normalized = useDeferredValue(searchText(query));
  const items = (services.data?.value ?? []).filter((service) => {
    if (!normalized) return true;
    return searchText([service.name, service.description, ...service.items.map(({ name }) => name)].join(" "))
      .includes(normalized);
  });
  return <View style={[styles.flex, { backgroundColor: colors.background }]}>
    <FlashList
      data={items}
      keyExtractor={(item) => item.slug}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl colors={[colors.brand]} refreshing={services.isRefetching} onRefresh={() => void services.refetch()} />}
      ListHeaderComponent={<View style={styles.section}>
        <Panel accent>
          <BrandMark />
          <Heading title="خدمات آفاق‌اپ" summary="خدمت موردنیازتان را پیدا کنید و تعرفه‌ها را ببینید." />
        </Panel>
        <Field label="جست‌وجوی خدمات" placeholder="نام خدمت یا نوع درخواست" value={query} onChangeText={setQuery} returnKeyType="search" />
        {services.data?.cached ? <SnapshotNote savedAt={services.data.savedAt} /> : null}
      </View>}
      ListEmptyComponent={services.data
        ? <State icon="search-outline" title={normalized ? "خدمتی با این عبارت پیدا نشد" : "هنوز خدمتی منتشر نشده است"} />
        : <LoadState error={services.error} retry={() => void services.refetch()} />}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      renderItem={({ item }) => <Item title={item.name} icon="grid-outline" summary={item.description}
        meta={number(item.items.length) + " تعرفه"} onPress={() => router.push({ pathname: "/services/[slug]", params: { slug: item.slug } })} />}
    />
  </View>;
}

export function ServiceScreen() {
  const slug = useSlug();
  const result = useService(slug);
  const router = useRouter();
  const user = useSession((state) => state.user);
  const service = result.data?.value;
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    {!slug ? <State title="نشانی خدمت معتبر نیست" /> : service ? <>
      <Heading title={service.name} summary={service.description} />
      {result.data?.cached ? <SnapshotNote savedAt={result.data.savedAt} /> : null}
      <Copy variant="heading">تعرفه‌ها</Copy>
      {service.items.length ? service.items.map((row) => <Item key={row.id} title={row.name} summary={row.description} meta={row.price > 0 ? money(row.price) : "پس از بررسی"} />)
        : <State title="برای این خدمت تعرفه‌ای منتشر نشده است" />}
      {user?.role === "customer" || !user ? <Action label={user ? "ثبت درخواست" : "ورود برای ثبت درخواست"} icon="add-outline"
        onPress={() => user ? router.push({ pathname: "/customer/new", params: { service: String(service.id) } }) : router.push("/login")} /> : null}
    </> : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Page>;
}

function ArticleList({ articles }: { articles: Article[] }) {
  const router = useRouter();
  if (!articles.length) return <State icon="book-outline" title="مقاله‌ای برای نمایش نیست" />;
  return <>{articles.map((article) => <Item
    key={article.id}
    title={article.title}
    summary={article.excerpt}
    meta={[article.category, article.publishedAt ? date(article.publishedAt) : ""].filter(Boolean).join(" · ")}
    icon="document-text-outline"
    onPress={() => router.push({ pathname: "/blog/[slug]", params: { slug: article.slug } })}
  />)}</>;
}

export function BlogScreen() {
  const router = useRouter();
  const categories = useCategories();
  const articles = useArticles();
  return <Page refresh={() => { void categories.refetch(); void articles.refetch(); }} refreshing={articles.isRefetching || categories.isRefetching}>
    <Heading title="وبلاگ" summary="راهنما و مقاله دربارهٔ خدمات آفاق‌اپ" />
    {articles.data?.cached ? <SnapshotNote savedAt={articles.data.savedAt} /> : null}
    {categories.data?.value.length ? <>
      <Copy variant="heading">دسته‌بندی‌ها</Copy>
      <View style={styles.chips}>{categories.data.value.map((category) => <Action key={category.slug} variant="secondary" label={category.name}
        onPress={() => router.push({ pathname: "/blog/category/[slug]", params: { slug: category.slug } })} />)}</View>
    </> : null}
    {articles.data ? <ArticleList articles={articles.data.value} /> : <LoadState error={articles.error} retry={() => void articles.refetch()} />}
  </Page>;
}

export function BlogCategoryScreen() {
  const slug = useSlug();
  const categories = useCategories();
  const category = categories.data?.value.find((value) => value.slug === slug);
  const result = useArticles(category?.name);
  return <Page refresh={() => { void categories.refetch(); if (category) void result.refetch(); }} refreshing={categories.isRefetching || result.isRefetching}>
    {!slug ? <State title="نشانی دسته معتبر نیست" />
      : categories.isPending || categories.isError
        ? <LoadState error={categories.error} retry={() => void categories.refetch()} />
        : !category ? <State title="دسته پیدا نشد" /> : <>
          <Heading title={category.name} summary={category.description} />
          {result.data?.cached ? <SnapshotNote savedAt={result.data.savedAt} /> : null}
          {result.data ? <ArticleList articles={result.data.value} /> : <LoadState error={result.error} retry={() => void result.refetch()} />}
        </>}
  </Page>;
}

function ArticleLine({ line }: { line: string }) {
  const [failed, setFailed] = useState(false);
  const heading = /^#{2,3}\s+/.test(line);
  const cleaned = line.replace(/^#{2,3}\s+/, "").replace(/^-\s+/, "• ");
  const parts = cleaned.split(/(\[[^\]]+\]\([^)]+\))/g);
  return <>
    <Copy variant={heading ? "heading" : "body"}>
      {parts.map((part, index) => {
        const match = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
        const link = publicLink(match?.[2]);
        if (!link) return match?.[1] ?? part;
        return <Copy key={index} tone="brand" accessibilityRole="link" style={styles.underline}
          onPress={() => void Linking.openURL(link).catch(() => setFailed(true))}>{match?.[1]}</Copy>;
      })}
    </Copy>
    {failed ? <Notice warning message="باز کردن پیوند ممکن نبود." /> : null}
  </>;
}

export function ArticleScreen() {
  const slug = useSlug();
  const router = useRouter();
  const result = useArticle(slug);
  const articles = useArticles();
  const article = result.data?.value;
  const cover = publicLink(article?.coverImage);
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    {!slug ? <State title="نشانی مقاله معتبر نیست" /> : article ? <>
      <Heading title={article.title} summary={article.excerpt} />
      <Copy tone="muted" variant="small">{[article.authorName, article.publishedAt && date(article.publishedAt)].filter(Boolean).join(" · ")}</Copy>
      {result.data?.cached ? <SnapshotNote savedAt={result.data.savedAt} /> : null}
      {cover ? <Image source={cover} style={styles.cover} contentFit="cover" accessibilityIgnoresInvertColors /> : null}
      {(article.body ?? "").split("\n").filter((line) => line.trim()).map((line, index) => <ArticleLine key={index} line={line} />)}
      {article.categorySlug ? <Action label={"مقاله‌های " + article.category} variant="secondary"
        onPress={() => router.push({ pathname: "/blog/category/[slug]", params: { slug: article.categorySlug } })} /> : null}
      {(articles.data?.value ?? []).filter((row) => row.categorySlug === article.categorySlug && row.id !== article.id).slice(0, 3)
        .map((row) => <Item key={row.id} title={row.title} onPress={() => router.push({ pathname: "/blog/[slug]", params: { slug: row.slug } })} />)}
    </> : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Page>;
}

export function AnnouncementsScreen() {
  const result = useAnnouncements();
  return <Page refreshing={result.isRefetching} refresh={() => void result.refetch()}>
    <Heading title="اطلاعیه‌ها" />
    {!result.data ? <LoadState error={result.error} retry={() => void result.refetch()} /> : <>
      {result.data.cached ? <SnapshotNote savedAt={result.data.savedAt} /> : null}
      {result.data.value.length ? result.data.value.map((announcement) => {
        const action = publicLink(announcement.link);
        const source = publicLink(announcement.sourceUrl);
        return <Panel key={announcement.id} accent={announcement.level !== "info"}>
          <Copy variant="heading" tone={announcement.level === "danger" ? "danger" : "text"}>{announcement.title}</Copy>
          <Copy>{announcement.body}</Copy>
          {announcement.publishedAt ? <Copy tone="muted" variant="small">{date(announcement.publishedAt)}</Copy> : null}
          {announcement.startsAt ? <Copy variant="small">شروع {date(announcement.startsAt)}</Copy> : null}
          {announcement.deadlineAt ? <Copy variant="small">مهلت {date(announcement.deadlineAt)}</Copy> : null}
          {action ? <External label={announcement.linkLabel || "مشاهدهٔ جزئیات"} link={action} /> : null}
          {source ? <External label={announcement.sourceName || "مشاهدهٔ منبع"} link={source} /> : null}
        </Panel>;
      }) : <State icon="megaphone-outline" title="اطلاعیه‌ای منتشر نشده است" />}
    </>}
  </Page>;
}

export function AboutScreen() {
  const result = useSite();
  const site = result.data?.value;
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    <Heading title="دربارهٔ آفاق‌اپ" />
    {result.data?.cached ? <SnapshotNote savedAt={result.data.savedAt} /> : null}
    {site ? <Panel><Copy variant="heading">{site.tagline}</Copy><Copy>{site.description}</Copy></Panel>
      : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Page>;
}

export function ContactScreen() {
  const result = useSite();
  const site = result.data?.value;
  const phone = site?.phone.replace(/[^\d+]/g, "") ?? "";
  const email = site?.email.trim() ?? "";
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    <Heading title="تماس با آفاق‌اپ" />
    {result.data?.cached ? <SnapshotNote savedAt={result.data.savedAt} /> : null}
    {!site ? <LoadState error={result.error} retry={() => void result.refetch()} /> : <>
      {site.phone ? <Panel><Copy variant="heading">تلفن</Copy><Copy>{site.phone}</Copy>
        {/^\+?\d{5,17}$/.test(phone) ? <External label="تماس تلفنی" link={"tel:" + phone} /> : null}</Panel> : null}
      {email ? <Panel><Copy variant="heading">ایمیل</Copy><Copy>{email}</Copy>
        {/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email) ? <External label="ارسال ایمیل" link={"mailto:" + email} /> : null}</Panel> : null}
      {site.address ? <Item title="نشانی" summary={site.address} icon="location-outline" /> : null}
      {!site.phone && !email && !site.address ? <State title="اطلاعات تماس منتشر نشده است" /> : null}
    </>}
  </Page>;
}

export function MoreScreen() {
  const router = useRouter();
  const session = useSession();
  return <Page>
    <BrandMark />
    <Heading title="آفاق‌اپ" />
    <Item title={session.user ? "حساب کاربری" : "ورود به حساب"} icon="person-circle-outline"
      onPress={() => router.push(session.user ? "/account" : "/login")} />
    <Item title="دربارهٔ آفاق‌اپ" icon="information-circle-outline" onPress={() => router.push("/about")} />
    <Item title="تماس با ما" icon="call-outline" onPress={() => router.push("/contact")} />
  </Page>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 24 },
  section: { gap: 14, marginBottom: 14 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  separator: { height: 10 },
  cover: { height: 210, borderRadius: 16 },
  underline: { textDecorationLine: "underline" },
});
