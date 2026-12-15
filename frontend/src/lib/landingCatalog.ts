import type { ServiceItemRow, ServiceRow } from "./publicApi";
import { normalizeSearch } from "./servicePresentation";

export const catalogGroups = [
  {
    key: "vehicle",
    label: "خودرو و حمل‌ونقل",
    family: "admin",
    match: /خودرو|پلاک|حمل|سوخت/,
  },
  {
    key: "identity",
    label: "استعلام و هویت",
    family: "admin",
    match: /هویت|احوال|گذرنامه|نشانی|استعلام/,
  },
  {
    key: "housing",
    label: "رفاهی و مسکن",
    family: "admin",
    match: /مسکن|ملک|املاک|اسکان|یارانه|رفاه|بیمه/,
  },
  {
    key: "justice",
    label: "امور قضایی",
    family: "admin",
    match: /قضایی|ثنا|حقوقی|انتظامی|نظام وظیفه/,
  },
  {
    key: "tax",
    label: "مالیات و کسب‌وکار",
    family: "admin",
    match: /مالیات|شرکت|ثبتی|مجوز|کسب/,
  },
  {
    key: "registration",
    label: "ثبت‌نام و امور اداری",
    family: "admin",
    match: /ثبت نام|ثبت‌نام|استخدام|آزمون|اداری/,
  },
  {
    key: "translation",
    label: "ترجمه تخصصی",
    family: "specialist",
    match: /ترجمه/,
  },
  {
    key: "typing",
    label: "تایپ و ویراستاری",
    family: "specialist",
    match: /تایپ|ویراست|صفحه ارایی/,
  },
  {
    key: "study",
    label: "پاورپوینت و امور دانشجویی",
    family: "specialist",
    match: /پاورپوینت|ارائه|دانشجویی|تحصیلی|[اآ]موزش|دانشگاه|فایل/,
  },
] as const;

export type CatalogGroup = Omit<(typeof catalogGroups)[number], "match">;

export function catalogGroup(category: ServiceRow): CatalogGroup {
  const name = normalizeSearch(category.name);
  const { key, label, family } =
    catalogGroups.find((group) => group.match.test(name)) ?? catalogGroups[5];
  return { key, label, family };
}

export type CatalogEntry = ServiceItemRow & {
  category: ServiceRow;
  group: CatalogGroup;
  href: string;
  image: string;
};

export function itemHref(category: ServiceRow, item: ServiceItemRow) {
  const suffix = item.slug ? `-${encodeURIComponent(item.slug)}` : "";
  return `${categoryHref(category)}/${item.id}${suffix}`;
}

export function categoryHref(category: ServiceRow) {
  return `/services/${encodeURIComponent(category.slug)}`;
}

const serviceArtwork: [RegExp, string][] = [
  [/تعویض پلاک/, "plates"],
  [/خلافی/, "violations"],
  [/استعلام مالیاتی/, "tax-inquiry"],
  [/اظهارنامه/, "tax-return"],
  [/ثبت شرکت/, "company-new"],
  [/تغییرات ثبتی/, "company-change"],
  [/کارت ملی/, "national-card"],
  [/کد پستی/, "postal-code"],
  [/یارانه/, "identity"],
  [/ابلاغیه/, "judicial-notice"],
  [/آزمون/, "exam"],
  [/ویراستاری متن/, "proofreading"],
  [/قالب بندی گزارش|صفحه ارایی|صفحه آرایی/, "report"],
  [/پاورپوینت|اسلاید/, "slides"],
  [/فایل|اسکن|pdf/i, "files"],
  [/شرکت|ثبتی/, "company"],
  [/ویراست|تایپ/, "typing"],
  [/ترجمه/, "translation"],
];

export function artFor(category: ServiceRow, item?: ServiceItemRow) {
  if (
    item?.coverImage &&
    /^\/(?:landing\/|uploads\/landing\/)[^/\\?#]+\.(?:webp|png|jpg|jpeg)$/.test(
      item.coverImage,
    )
  ) {
    return item.coverImage;
  }
  const name = normalizeSearch(item?.name ?? category.name);
  const art =
    serviceArtwork.find(([match]) => match.test(name))?.[1] ??
    catalogGroup(category).key;
  return `/landing/${art}.webp`;
}

export function catalogEntries(categories: ServiceRow[]): CatalogEntry[] {
  return categories.flatMap((category) =>
    category.items.map((item) => ({
      ...item,
      category,
      group: catalogGroup(category),
      href: itemHref(category, item),
      image: artFor(category, item),
    })),
  );
}

export function popularEntries(
  categories: ServiceRow[],
  featured: { serviceId: number }[] = [],
) {
  const entries = catalogEntries(categories);
  const selected = Array.from(
    new Set(featured.map(({ serviceId }) => serviceId)),
  )
    .map((id) => entries.find((item) => item.id === id))
    .filter((entry): entry is CatalogEntry => entry !== undefined);
  if (selected.length) return selected;

  const names =
    /تایپ فارسی|تعویض پلاک|طراحی پاورپوینت|ثبت اطلاعات املاک|استعلام خلافی|ترجمه تخصصی|تنظیم اظهارنامه|ابلاغیه/;
  return [
    ...entries.filter((item) => names.test(item.name)),
    ...entries.filter((item) => !names.test(item.name)),
  ].slice(0, 8);
}

export const numberFa = (value: number) => value.toLocaleString("fa-IR");
