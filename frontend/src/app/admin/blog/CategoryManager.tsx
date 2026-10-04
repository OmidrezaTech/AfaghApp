"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Empty, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import type { CategoryRow } from "./types";

/** صفحه مستقل مدیریت دسته‌بندی‌های وبلاگ */
export default function CategoryManagerPage() {
  const [cats, setCats] = useState<CategoryRow[] | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [slug, setSlug] = useState("");
  const [edit, setEdit] = useState<{
    id: number;
    name: string;
    slug: string;
    description: string;
    isActive: boolean;
  } | null>(null);
  const [delId, setDelId] = useState<number | null>(null);
  const [moveTo, setMoveTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const reload = useCallback(
    () =>
      api
        .get<CategoryRow[]>("/api/admin/blog/categories")
        .then(setCats)
        .catch((e) => {
          setErr(e.message);
          setCats([]);
        }),
    [],
  );

  useEffect(() => {
    reload();
  }, [reload]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      await fn();
      reload();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const create = () =>
    run(async () => {
      if (name.trim().length < 2) throw new Error("نام دسته خیلی کوتاه است");
      await api.post("/api/admin/blog/categories", {
        name: name.trim(),
        description: description.trim(),
        slug: slug.trim() || null,
      });
      setName("");
      setDescription("");
      setSlug("");
      setMsg("دسته جدید ساخته شد");
    });

  const saveEdit = () =>
    run(async () => {
      if (!edit) return;
      await api.patch(`/api/admin/blog/categories/${edit.id}`, {
        name: edit.name.trim(),
        slug: edit.slug.trim() || null,
        description: edit.description.trim(),
        isActive: edit.isActive,
      });
      setEdit(null);
      setMsg("تغییرات ذخیره شد");
    });

  const toggleActive = (c: CategoryRow) =>
    run(async () => {
      await api.patch(`/api/admin/blog/categories/${c.id}`, {
        name: c.name,
        slug: c.slug,
        description: c.description,
        isActive: !c.isActive,
      });
    });

  const move = (idx: number, dir: -1 | 1) =>
    run(async () => {
      const j = idx + dir;
      if (j < 0 || j >= (cats?.length ?? 0)) return;
      const next = [...(cats ?? [])];
      [next[idx], next[j]] = [next[j], next[idx]];
      await api.post("/api/admin/blog/categories/reorder", {
        order: next.filter((c) => c.id).map((c) => c.id as number),
      });
    });

  const remove = (c: CategoryRow) =>
    run(async () => {
      if (c.count > 0 && !moveTo)
        throw new Error("مقصد انتقال مقاله‌ها را انتخاب کنید");
      const url =
        c.count > 0
          ? `/api/admin/blog/categories/${c.id}?moveTo=${encodeURIComponent(moveTo)}`
          : `/api/admin/blog/categories/${c.id}`;
      const res = await api.del<{ moved: number }>(url);
      setDelId(null);
      setMoveTo("");
      setMsg(
        res?.moved
          ? `${res.moved.toLocaleString("fa-IR")} مقاله منتقل و دسته حذف شد`
          : "دسته حذف شد",
      );
    });

  /** دسته‌ی یتیم (فقط روی مقاله‌های قدیمی) را به جدول مدیریت اضافه می‌کند */
  const adopt = (c: CategoryRow) =>
    run(async () => {
      await api.post("/api/admin/blog/categories", {
        name: c.name,
        description: c.description,
        slug: null,
      });
      setMsg("دسته ثبت شد");
    });

  const total = cats?.reduce((s, c) => s + c.count, 0) ?? 0;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/blog"
            className="btn-ghost btn-icon"
            aria-label="بازگشت به مدیریت مطالب"
          >
            <Icon name="back" size={17} />
          </Link>
          <div>
            <h1 className="page-title flex items-center gap-2">
              <Icon name="tag" size={20} className="text-accent" />
              دسته‌بندی‌های وبلاگ
            </h1>
            {cats && (
              <p className="mt-0.5 text-[11px] text-muted">
                {cats.length.toLocaleString("fa-IR")} دسته ·{" "}
                {total.toLocaleString("fa-IR")} مقاله
              </p>
            )}
          </div>
        </div>
        <Link href="/admin/blog/new" className="btn-primary">
          <Icon name="plus" size={15} />
          مطلب جدید
        </Link>
      </header>

      {msg && <Alert tone="success">{msg}</Alert>}
      {err && <Alert>{err}</Alert>}

      {/* افزودن دسته جدید */}
      <div className="card space-y-3 p-4">
        <h2 className="text-xs font-semibold">افزودن دسته‌ی جدید</h2>
        <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_160px_auto]">
          <input
            aria-label="نام دسته"
            className="input"
            placeholder="نام دسته، مثلا: قوانین و مقررات"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            aria-label="توضیحات دسته"
            className="input"
            placeholder="توضیح کوتاه برای صفحه دسته (سئو)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <input
            aria-label="نشانی دسته"
            className="input text-left"
            placeholder="slug"
            dir="ltr"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
          <button className="btn-primary" disabled={busy} onClick={create}>
            <Icon name="plus" size={14} />
            افزودن
          </button>
        </div>
        <p className="text-[10px] leading-6 text-muted">
          اگر slug را خالی بگذارید از روی نام ساخته می‌شود. دسته‌ی تازه در سایت
          عمومی وقتی دیده می‌شود که حداقل یک مقاله منتشرشده داشته باشد. ترتیب
          نمایش با دکمه‌های بالا/پایین تغییر می‌کند.
        </p>
      </div>

      {/* فهرست دسته‌ها */}
      {cats === null ? (
        <Spinner />
      ) : cats.length === 0 ? (
        <Empty text="هنوز دسته‌ای ثبت نشده است" />
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {cats.map((c, i) => (
            <div key={c.slug} className="card space-y-3 p-4">
              {edit?.id === c.id ? (
                <div className="space-y-2">
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px]">
                    <input
                      aria-label="نام دسته"
                      className="input"
                      value={edit.name}
                      onChange={(e) =>
                        setEdit({ ...edit, name: e.target.value })
                      }
                    />
                    <input
                      aria-label="نشانی دسته"
                      className="input text-left"
                      dir="ltr"
                      placeholder="slug"
                      value={edit.slug}
                      onChange={(e) =>
                        setEdit({ ...edit, slug: e.target.value })
                      }
                    />
                  </div>
                  <input
                    aria-label="توضیحات دسته"
                    className="input"
                    placeholder="توضیح دسته"
                    value={edit.description}
                    onChange={(e) =>
                      setEdit({ ...edit, description: e.target.value })
                    }
                  />
                  <label className="flex cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={edit.isActive}
                      onChange={(e) =>
                        setEdit({ ...edit, isActive: e.target.checked })
                      }
                    />
                    در منوی عمومی سایت نمایش داده شود
                  </label>
                  <div className="flex gap-2">
                    <button
                      className="btn-primary flex-1"
                      disabled={busy}
                      onClick={saveEdit}
                    >
                      ذخیره
                    </button>
                    <button className="btn-ghost" onClick={() => setEdit(null)}>
                      انصراف
                    </button>
                  </div>
                  <p className="text-[10px] text-muted">
                    با تغییر نام یا slug، مقاله‌های این دسته و نشانی صفحه دسته
                    هم به‌روز می‌شوند.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-bold">{c.name}</span>
                        <span
                          className="badge bg-ink/[0.06] text-muted"
                          dir="ltr"
                        >
                          /blog/category/{c.slug}
                        </span>
                        {!c.isActive && (
                          <span className="badge bg-warn/10 text-warn">
                            غیرفعال
                          </span>
                        )}
                        {c.id === null && (
                          <span className="badge bg-danger/10 text-danger">
                            یتیم
                          </span>
                        )}
                      </div>
                      {c.description && (
                        <p className="line-clamp-2 text-[11px] leading-6 text-muted">
                          {c.description}
                        </p>
                      )}
                      <span className="block text-[10px] text-muted">
                        {c.count.toLocaleString("fa-IR")} مقاله
                        {c.publishedCount !== c.count &&
                          ` · ${c.publishedCount.toLocaleString("fa-IR")} منتشرشده`}
                      </span>
                    </div>
                    {c.id !== null && (
                      <div className="flex shrink-0 flex-col gap-1">
                        <button
                          className="btn-ghost btn-icon"
                          disabled={busy || i === 0}
                          onClick={() => move(i, -1)}
                          title="بالاتر"
                        >
                          <Icon name="up" size={14} />
                        </button>
                        <button
                          className="btn-ghost btn-icon"
                          disabled={busy || i === cats.length - 1}
                          onClick={() => move(i, 1)}
                          title="پایین‌تر"
                        >
                          <Icon name="down" size={14} />
                        </button>
                      </div>
                    )}
                  </div>

                  {delId === c.id && (
                    <div className="space-y-2 rounded-xl border border-danger/40 bg-danger/[0.04] p-3">
                      <span className="block text-[11px] font-bold text-danger">
                        {c.count.toLocaleString("fa-IR")} مقاله به کدام دسته
                        منتقل شود؟
                      </span>
                      <select
                        aria-label="دسته مقصد"
                        className="input"
                        value={moveTo}
                        onChange={(e) => setMoveTo(e.target.value)}
                      >
                        <option value="">— انتخاب دسته مقصد —</option>
                        {cats
                          .filter((o) => o.name !== c.name)
                          .map((o) => (
                            <option key={o.slug} value={o.name}>
                              {o.name}
                            </option>
                          ))}
                      </select>
                      <div className="flex gap-2">
                        <button
                          className="btn-danger flex-1"
                          disabled={busy}
                          onClick={() => remove(c)}
                        >
                          انتقال و حذف
                        </button>
                        <button
                          className="btn-ghost"
                          onClick={() => setDelId(null)}
                        >
                          انصراف
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                    {c.id !== null ? (
                      <>
                        <button
                          className="btn-ghost btn-sm"
                          onClick={() =>
                            setEdit({
                              id: c.id as number,
                              name: c.name,
                              slug: c.slug,
                              description: c.description,
                              isActive: c.isActive,
                            })
                          }
                        >
                          <Icon name="pencil" size={13} />
                          ویرایش
                        </button>
                        <button
                          className="btn-ghost btn-sm"
                          disabled={busy}
                          onClick={() => toggleActive(c)}
                        >
                          <Icon
                            name={c.isActive ? "lock" : "online"}
                            size={13}
                          />
                          {c.isActive ? "غیرفعال کردن" : "فعال کردن"}
                        </button>
                        <button
                          className="btn-danger btn-sm mr-auto"
                          onClick={() => {
                            setDelId(c.id);
                            setMoveTo("");
                          }}
                        >
                          <Icon name="trash" size={13} />
                          حذف
                        </button>
                      </>
                    ) : (
                      <button
                        className="btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() => adopt(c)}
                      >
                        <Icon name="check" size={13} />
                        ثبت در مدیریت دسته‌ها
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
