"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import type { CategoryRow, PostRow, SeoReport } from "./types";

const NEW_CAT = "__new__";

const EMPTY = {
  title: "",
  slug: "",
  body: "",
  excerpt: "",
  category: "",
  seoTitle: "",
  seoDescription: "",
  isPublished: false,
};

const SEO_TITLE_MAX = 60;
const SEO_DESC_MAX = 155;

/** ویرایشگر مطلب — هم برای «مطلب جدید» و هم برای ویرایش (postId دارد) */
export default function PostEditor({ postId }: { postId?: number }) {
  const router = useRouter();
  const editing = typeof postId === "number";
  const [form, setForm] = useState({ ...EMPTY });
  const [freshCat, setFreshCat] = useState("");
  const [cats, setCats] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(editing);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  // تحلیل سئو
  const [report, setReport] = useState<SeoReport | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [showSeo, setShowSeo] = useState(false);

  const loadCats = useCallback(
    () =>
      api
        .get<CategoryRow[]>("/api/admin/blog/categories")
        .then(setCats)
        .catch(() => setCats([])),
    [],
  );

  useEffect(() => {
    loadCats();
  }, [loadCats]);

  // بارگذاری مقاله در حالت ویرایش
  useEffect(() => {
    if (!editing) return;
    setLoading(true);
    api
      .get<PostRow>(`/api/admin/blog/${postId}`)
      .then((full) => {
        setForm({
          title: full.title,
          slug: full.slug,
          body: full.body ?? "",
          excerpt: full.excerpt,
          category: full.category,
          seoTitle: full.seoTitle ?? "",
          seoDescription: full.seoDescription ?? "",
          isPublished: full.isPublished,
        });
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [editing, postId]);

  const analyze = async () => {
    setAnalyzing(true);
    setError("");
    try {
      const r = await api.post<SeoReport>("/api/admin/blog/seo-analyze", {
        title: form.title,
        body: form.body,
        excerpt: form.excerpt,
        seoTitle: form.seoTitle,
        seoDescription: form.seoDescription,
        category: form.category === NEW_CAT ? freshCat : form.category,
      });
      setReport(r);
      setShowSeo(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const save = async (publish?: boolean) => {
    if (form.title.trim().length < 5 || form.body.trim().length < 20) {
      setError("عنوان (۵ حرف) و متن (۲۰ حرف) الزامی است");
      return;
    }
    const category =
      form.category === NEW_CAT ? freshCat.trim() : form.category;
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const payload = {
        ...form,
        category,
        ...(publish === undefined ? {} : { isPublished: publish }),
      };
      if (editing) await api.patch(`/api/admin/blog/${postId}`, payload);
      else await api.post("/api/admin/blog", payload);
      if (!editing) {
        // بعد از ساخت، به صفحه مدیریت مطالب برگرد تا فهرست بلند نشود
        router.push("/admin/blog");
        router.refresh();
        return;
      }
      setMsg("ذخیره شد");
      setReport(null);
      loadCats();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Spinner />;

  const activeCats = cats.filter((c) => c.isActive);

  return (
    <div className="space-y-5">
      {/* سربرگ */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/blog"
            className="btn-ghost btn-icon"
            aria-label="بازگشت به فهرست مطالب"
          >
            <Icon name="back" size={17} />
          </Link>
          <h1 className="page-title">
            {editing ? "ویرایش مطلب" : "مطلب جدید"}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {editing && (
            <button
              className="btn-ghost"
              disabled={busy}
              onClick={() => save(!form.isPublished)}
            >
              <Icon name={form.isPublished ? "lock" : "online"} size={15} />
              {form.isPublished ? "تبدیل به پیش‌نویس" : "انتشار"}
            </button>
          )}
          <button
            className="btn-primary"
            disabled={busy}
            onClick={() => save()}
          >
            <Icon name="check" size={15} />
            {editing ? "ذخیره تغییرات" : "ذخیره پیش‌نویس"}
          </button>
        </div>
      </header>

      {msg && <Alert tone="success">{msg}</Alert>}
      {error && <Alert>{error}</Alert>}

      {/* ستون اصلی + ستون کناری — در دسکتاپ از عرض استفاده می‌شود */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="card space-y-4 p-5">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-muted">
              عنوان مقاله
            </label>
            <input
              aria-label="عنوان"
              className="input"
              placeholder="مثلاً: فاکتور سفارش را چطور بررسی و پرداخت کنم؟"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-muted">
              خلاصه کوتاه
            </label>
            <textarea
              aria-label="خلاصه کوتاه"
              className="input min-h-[80px]"
              placeholder="خلاصه‌ای که در فهرست مطالب و نتایج گوگل نمایش داده می‌شود"
              value={form.excerpt}
              onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-muted">
              متن مقاله — با <code className="rounded bg-line/60 px-1">##</code>{" "}
              برای تیتر و <code className="rounded bg-line/60 px-1">-</code>{" "}
              برای بولت
            </label>
            <textarea
              aria-label="متن"
              className="input min-h-[420px] font-mono text-[13px] leading-7"
              placeholder={
                "مقدمه مقاله...\n\n## تیتر بخش اول\nمتن بخش اول...\n\n- نکته اول\n- نکته دوم"
              }
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
            <p className="mt-1 text-[10px] text-muted">
              {form.body
                .trim()
                .split(/\s+/)
                .filter(Boolean)
                .length.toLocaleString("fa-IR")}{" "}
              کلمه
            </p>
          </div>
        </div>

        {/* ---------- ستون کناری ---------- */}
        <div className="space-y-4">
          <div className="card space-y-3 p-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold">
              <Icon name="tag" size={15} className="text-accent" />
              انتشار
            </h2>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) =>
                  setForm({ ...form, isPublished: e.target.checked })
                }
              />
              انتشار عمومی
            </label>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-muted">
                دسته‌بندی
              </label>
              <select
                aria-label="دسته‌بندی مطلب"
                className="input"
                value={form.category || (freshCat ? NEW_CAT : "")}
                onChange={(e) => {
                  const v = e.target.value;
                  setForm({ ...form, category: v });
                  if (v !== NEW_CAT) setFreshCat("");
                }}
              >
                <option value="">— انتخاب دسته —</option>
                {activeCats.map((c) => (
                  <option key={c.slug} value={c.name}>
                    {c.name}
                  </option>
                ))}
                <option value={NEW_CAT}>＋ دسته‌ی جدید…</option>
              </select>
              {form.category === NEW_CAT && (
                <input
                  aria-label="نام دسته جدید"
                  className="input mt-2"
                  placeholder="نام دسته جدید"
                  value={freshCat}
                  onChange={(e) => setFreshCat(e.target.value)}
                />
              )}
              <Link
                href="/admin/blog/categories"
                className="mt-1.5 inline-block text-[10px] font-bold text-accent hover:underline"
              >
                مدیریت دسته‌بندی‌ها
              </Link>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-muted">
                نشانی صفحه (اسلاگ)
              </label>
              <div className="flex items-center gap-2" dir="ltr">
                <span className="shrink-0 text-xs text-muted">/blog/</span>
                <input
                  aria-label="نشانی صفحه"
                  className="input text-left"
                  placeholder="payment-guide"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* سئو */}
          <div className="card space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-xs font-semibold">
                <Icon name="gauge" size={15} className="text-accent" />
                سئو
              </h2>
              <button
                onClick={() => setShowSeo((v) => !v)}
                className={`chip ${showSeo ? "chip-active" : ""}`}
              >
                {showSeo ? "بستن" : "تنظیمات سئو"}
              </button>
            </div>

            <button
              className="btn-accent w-full"
              disabled={analyzing}
              onClick={analyze}
            >
              <Icon name={analyzing ? "clock" : "gauge"} size={15} />
              {analyzing ? "در حال بررسی..." : "بررسی متن و درصد موفقیت"}
            </button>

            {showSeo && (
              <div className="space-y-3 border-t border-line pt-3">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-bold text-muted">
                      عنوان سئو (Title)
                    </label>
                    <span
                      className={`text-[10px] font-bold ${
                        form.seoTitle.length > SEO_TITLE_MAX
                          ? "text-danger"
                          : "text-muted"
                      }`}
                    >
                      {form.seoTitle.length.toLocaleString("fa-IR")} /{" "}
                      {SEO_TITLE_MAX}
                    </span>
                  </div>
                  <input
                    aria-label="عنوان سئو"
                    className="input"
                    placeholder="اگر خالی باشد، عنوان مقاله استفاده می‌شود"
                    value={form.seoTitle}
                    onChange={(e) =>
                      setForm({ ...form, seoTitle: e.target.value })
                    }
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-bold text-muted">
                      توضیحات متا
                    </label>
                    <span
                      className={`text-[10px] font-bold ${
                        form.seoDescription.length > SEO_DESC_MAX
                          ? "text-danger"
                          : "text-muted"
                      }`}
                    >
                      {form.seoDescription.length.toLocaleString("fa-IR")} /{" "}
                      {SEO_DESC_MAX}
                    </span>
                  </div>
                  <textarea
                    aria-label="توضیحات متا"
                    className="input min-h-[70px]"
                    placeholder="۷۰ تا ۱۵۵ کاراکتر"
                    value={form.seoDescription}
                    onChange={(e) =>
                      setForm({ ...form, seoDescription: e.target.value })
                    }
                  />
                </div>

                {/* پیش‌نمایش نتیجه گوگل */}
                <div className="rounded-xl border border-line bg-panel2 p-3">
                  <span className="mb-2 block text-[10px] font-bold text-muted">
                    پیش‌نمایش نتیجه گوگل
                  </span>
                  <div className="space-y-1" dir="ltr">
                    <div className="truncate text-[10px] text-success">
                      afaghapp.ir › blog › {form.slug || "…"}
                    </div>
                    <div className="truncate text-sm leading-6 text-accent">
                      {form.seoTitle || form.title || "عنوان مقاله"}
                    </div>
                    <div className="line-clamp-2 text-[11px] leading-5 text-muted">
                      {form.seoDescription ||
                        form.excerpt ||
                        "توضیحات متا اینجا نمایش داده می‌شود."}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {report && <SeoReportView r={report} />}
          </div>
        </div>
      </div>
    </div>
  );
}

/** نمایش گزارش سئو: درصد موفقیت + ریز معیارها + نکات بهبود */
function SeoReportView({ r }: { r: SeoReport }) {
  const tone =
    r.score >= 80
      ? { ring: "text-success", bg: "bg-success/10", bar: "bg-success" }
      : r.score >= 60
        ? { ring: "text-warn", bg: "bg-warn/10", bar: "bg-warn" }
        : { ring: "text-danger", bg: "bg-danger/10", bar: "bg-danger" };

  const tipTone: Record<string, string> = {
    bad: "border-danger/40 bg-danger/10 text-danger",
    warn: "border-warn/40 bg-warn/10 text-warn",
    info: "border-accent/40 bg-accent/10 text-accent",
    success: "border-success/40 bg-success/10 text-success",
  };
  const tipIcon: Record<string, string> = {
    bad: "x",
    warn: "bell",
    info: "tag",
    success: "check",
  };

  return (
    <div className="space-y-3 border-t border-line pt-3">
      {/* درصد موفقیت */}
      <div className="flex items-center gap-4">
        <div
          className={`flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-full border-4 border-current ${tone.ring} ${tone.bg}`}
        >
          <span className="text-xl font-semibold leading-none">
            {r.score.toLocaleString("fa-IR")}٪
          </span>
          <span className="mt-1 text-[10px] font-bold">سئو</span>
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="text-sm font-semibold">
            وضعیت: <span className={tone.ring}>{r.grade}</span>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
            <span>{r.metrics.words.toLocaleString("fa-IR")} کلمه</span>
            <span>{r.metrics.h2.toLocaleString("fa-IR")} تیتر H2</span>
            <span>{r.metrics.bullets.toLocaleString("fa-IR")} بولت</span>
            <span>{r.metrics.links.toLocaleString("fa-IR")} لینک داخلی</span>
            <span>
              ~{r.metrics.readMinutes.toLocaleString("fa-IR")} دقیقه مطالعه
            </span>
          </div>
        </div>
      </div>

      {/* ریز معیارها */}
      <div className="space-y-1.5">
        {r.checks.map((c) => (
          <div key={c.name} className="flex items-center gap-2">
            <span className="w-28 shrink-0 text-[10px] text-muted">
              {c.name}
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line/60">
              <div
                className={`h-full rounded-full ${c.percent >= 80 ? "bg-success" : c.percent >= 50 ? "bg-warn" : "bg-danger"}`}
                style={{ width: `${c.percent}%` }}
              />
            </div>
            <span className="w-9 shrink-0 text-left text-[10px] font-bold">
              {c.got}/{c.max}
            </span>
          </div>
        ))}
      </div>

      {/* نکات بهبود */}
      {r.tips.length > 0 && (
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold">
            نکاتی که این درصد را بالا می‌برند:
          </span>
          {r.tips.map((t, i) => (
            <div
              key={i}
              className={`flex items-start gap-2 rounded-lg border p-2 text-[11px] leading-6 ${tipTone[t.level] ?? tipTone.info}`}
            >
              <Icon
                name={tipIcon[t.level] ?? "tag"}
                size={13}
                className="mt-1 shrink-0"
              />
              <span>{t.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
