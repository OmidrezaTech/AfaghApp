"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Empty, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import { faDate } from "@/lib/types";
import type { CategoryRow, PostRow } from "./types";

/** فهرست مطالب — کوتاه و اسکن‌پذیر؛ ویرایش و دسته‌بندی صفحه جدا دارند */
export default function AdminBlogList() {
  const [rows, setRows] = useState<PostRow[] | null>(null);
  const [cats, setCats] = useState<CategoryRow[]>([]);
  const [q, setQ] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api
      .get<PostRow[]>("/api/admin/blog")
      .then(setRows)
      .catch((e) => {
        setError(e.message);
        setRows([]);
      });
    api
      .get<CategoryRow[]>("/api/admin/blog/categories")
      .then(setCats)
      .catch(() => setCats([]));
  }, []);
  useEffect(load, [load]);

  const shown = useMemo(() => {
    let list = rows ?? [];
    if (catFilter) list = list.filter((r) => r.category === catFilter);
    if (q.trim()) {
      const s = q.trim();
      list = list.filter((r) => r.title.includes(s) || r.slug.includes(s));
    }
    return list;
  }, [rows, catFilter, q]);

  const togglePublish = async (r: PostRow) => {
    try {
      // endpoint جداگانه تا متن مقاله دست‌نخورده بماند
      await api.post(`/api/admin/blog/${r.id}/publish`, {
        isPublished: !r.isPublished,
      });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const remove = async (id: number) => {
    if (!confirm("این مقاله حذف شود؟")) return;
    try {
      await api.del(`/api/admin/blog/${id}`);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const usedCats = cats.filter((c) =>
    (rows ?? []).some((r) => r.category === c.name),
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Icon name="clip" size={20} className="text-accent" />
            مدیریت مطالب
          </h1>
          {rows && (
            <p className="mt-0.5 text-[13px] text-muted">
              {shown.length.toLocaleString("fa-IR")} از{" "}
              {rows.length.toLocaleString("fa-IR")} مطلب
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/blog/categories" className="btn-ghost">
            <Icon name="tag" size={15} />
            دسته‌بندی‌ها
          </Link>
          <Link href="/admin/blog/new" className="btn-primary">
            <Icon name="plus" size={15} />
            مطلب جدید
          </Link>
        </div>
      </header>

      {error && <Alert>{error}</Alert>}

      {/* فیلترها */}
      <div className="card space-y-3 p-4">
        <div className="relative">
          <Icon
            name="search"
            size={15}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            aria-label="جستجو"
            className="input pr-9"
            placeholder="جستجو در عنوان یا نشانی مقاله…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        {usedCats.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setCatFilter("")}
              className={`chip ${!catFilter ? "chip-active" : ""}`}
            >
              همه
            </button>
            {usedCats.map((c) => (
              <button
                key={c.slug}
                onClick={() => setCatFilter(catFilter === c.name ? "" : c.name)}
                className={`chip ${catFilter === c.name ? "chip-active" : ""}`}
              >
                {c.name}
                <span className="opacity-60">
                  {(rows ?? [])
                    .filter((r) => r.category === c.name)
                    .length.toLocaleString("fa-IR")}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* فهرست */}
      {rows === null ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty text="مقاله‌ای وجود ندارد" />
      ) : shown.length === 0 ? (
        <Empty text="با این فیلتر مطلبی پیدا نشد" />
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {shown.map((r) => (
            <article key={r.id} className="card flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <Link
                  href={`/admin/blog/${r.id}`}
                  className="min-w-0 text-[16px] font-bold leading-7 transition-colors hover:text-accent"
                >
                  {r.title}
                </Link>
                <span
                  className={`badge shrink-0 ${
                    r.isPublished
                      ? "bg-success/10 text-success"
                      : "bg-muted/10 text-muted"
                  }`}
                >
                  {r.isPublished ? "منتشرشده" : "پیش‌نویس"}
                </span>
              </div>

              <p className="line-clamp-2 text-[14px] leading-7 text-muted">
                {r.excerpt}
              </p>

              <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                <span className="badge bg-accent/10 text-accent">
                  {r.category}
                </span>
                <span dir="ltr">/blog/{r.slug}</span>
                <span>{r.authorName}</span>
                <span>
                  {r.publishedAt ? faDate(r.publishedAt) : "بدون تاریخ"}
                </span>
              </div>

              <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-3">
                <Link href={`/admin/blog/${r.id}`} className="btn-ghost btn-sm">
                  <Icon name="pencil" size={13} />
                  ویرایش
                </Link>
                <button
                  className="btn-ghost btn-sm"
                  onClick={() => togglePublish(r)}
                >
                  <Icon name={r.isPublished ? "lock" : "online"} size={13} />
                  {r.isPublished ? "پیش‌نویس" : "انتشار"}
                </button>
                {r.isPublished && (
                  <a
                    href={`/blog/${r.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-ghost btn-sm"
                  >
                    <Icon name="forward" size={13} />
                    مشاهده
                  </a>
                )}
                <button
                  className="btn-danger btn-sm mr-auto"
                  onClick={() => remove(r.id)}
                >
                  <Icon name="trash" size={13} />
                  حذف
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
