"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { Alert, Empty, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import { faDate } from "@/lib/types";

interface VaultItem {
  id: number;
  groupName: string;
  label: string;
  value: string;
  fileUrl: string | null;
  fileName: string | null;
  kind: "info" | "file";
  isShared: boolean;
  updatedAt: string | null;
}

interface Group {
  name: string;
  count: number;
  items: VaultItem[];
}

/** گروه‌های پیشنهادی برای دسته‌بندی سریع فرم‌ها */
const SUGGESTED = ["اطلاعات هویتی", "اطلاعات تماس", "اطلاعات بانکی", "اطلاعات خودرو", "مدارک", "سایر"];

export default function VaultPage() {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // فرم افزودن/ویرایش
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState({ label: "", value: "", groupName: "" });
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // ارسال به گفتگوی سفارش
  const [shareOpen, setShareOpen] = useState(false);
  const [orders, setOrders] = useState<{ id: number; title: string }[]>([]);
  const [orderId, setOrderId] = useState("");
  const [picked, setPicked] = useState<number[]>([]);

  const load = useCallback(
    () =>
      api
        .get<{ items: VaultItem[]; groups: Group[] }>("/api/vault")
        .then((r) => {
          setGroups(r.groups);
          if (!form.groupName && r.groups.length) setForm((f) => ({ ...f, groupName: r.groups[0].name }));
        })
        .catch((e) => {
          setErr(e.message);
          setGroups([]);
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    load();
  }, [load]);

  const all = useMemo(() => (groups ?? []).flatMap((g) => g.items), [groups]);

  const shown = useMemo(() => {
    let list = all;
    if (group) list = list.filter((i) => i.groupName === group);
    if (q.trim()) {
      const s = q.trim();
      list = list.filter((i) => i.label.includes(s) || i.value.includes(s));
    }
    return list;
  }, [all, group, q]);

  const resetForm = () => {
    setEditing(null);
    setForm({ label: "", value: "", groupName: groups?.[0]?.name ?? "" });
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const save = async () => {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("label", form.label || file.name);
        fd.append("groupName", form.groupName || "مدارک");
        await api.postForm("/api/vault/file", fd);
        setMsg("فایل در بانک مدارک ذخیره شد");
      } else {
        const payload = {
          label: form.label,
          value: form.value,
          groupName: form.groupName || "عمومی",
        };
        if (editing) await api.patch(`/api/vault/${editing}`, payload);
        else await api.post("/api/vault", payload);
        setMsg(editing ? "تغییرات ذخیره شد" : "به بانک مدارک اضافه شد");
      }
      resetForm();
      load();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (it: VaultItem) => {
    if (!confirm(`«${it.label}» از بانک مدارک حذف شود؟`)) return;
    try {
      await api.del(`/api/vault/${it.id}`);
      if (editing === it.id) resetForm();
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const startEdit = (it: VaultItem) => {
    if (it.kind === "file") return;
    setEditing(it.id);
    setForm({ label: it.label, value: it.value, groupName: it.groupName });
    setFile(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** باز کردن فرستادن به اپراتور */
  const openShare = async () => {
    setShareOpen(true);
    setPicked([]);
    try {
      const list = await api.get<any[]>("/api/orders/mine");
      setOrders(
        (list ?? []).map((o) => ({
          id: o.id,
          title: `#${o.id} — ${o.serviceTypeName ?? o.title ?? "سفارش"}`,
        }))
      );
    } catch {
      setOrders([]);
    }
  };

  const share = async () => {
    if (!orderId || !picked.length) {
      setErr("سفارش و حداقل یک قلم را انتخاب کنید");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const r = await api.post<{ sent: number }>("/api/vault/share", {
        orderId: Number(orderId),
        itemIds: picked,
      });
      setMsg(`${r.sent.toLocaleString("fa-IR")} قلم برای اپراتور ارسال شد`);
      setShareOpen(false);
      load();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Icon name="archive" size={20} className="text-accent" />
            بانک مدارک
          </h1>
          <p className="mt-1 text-[11px] leading-6 text-muted">
            اطلاعات و مدارک را یک‌بار وارد کنید؛ هر زمان خواستید بدون تایپ دوباره برای اپراتور بفرستید.
          </p>
        </div>
        <button className="btn-primary" onClick={openShare}>
          <Icon name="send" size={15} />
          فرستادن به اپراتور
        </button>
      </header>

      {msg && <Alert tone="success">{msg}</Alert>}
      {err && <Alert>{err}</Alert>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ================= فهرست ================= */}
        <div className="space-y-4">
          <div className="card space-y-3 p-4">
            <div className="relative">
              <Icon
                name="search"
                size={15}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                className="input pr-9"
                placeholder="جستجو در بانک مدارک…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            {(groups?.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setGroup("")} className={`chip ${!group ? "chip-active" : ""}`}>
                  همه ({all.length.toLocaleString("fa-IR")})
                </button>
                {groups!.map((g) => (
                  <button
                    key={g.name}
                    onClick={() => setGroup(group === g.name ? "" : g.name)}
                    className={`chip ${group === g.name ? "chip-active" : ""}`}
                  >
                    {g.name}
                    <span className="opacity-60">{g.count.toLocaleString("fa-IR")}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {groups === null ? (
            <Spinner />
          ) : shown.length === 0 ? (
            <Empty text="هنوز چیزی در بانک مدارک ثبت نشده است" />
          ) : (
            <div className="space-y-4">
              {Array.from(new Set(shown.map((i) => i.groupName))).map((gname) => (
                <section key={gname} className="card overflow-hidden p-0">
                  <header className="flex items-center justify-between border-b border-line bg-panel2 px-4 py-3">
                    <span className="text-xs font-black">{gname}</span>
                    <span className="badge bg-ink/[0.06] text-muted">
                      {shown.filter((i) => i.groupName === gname).length.toLocaleString("fa-IR")} قلم
                    </span>
                  </header>
                  <ul className="divide-y divide-line">
                    {shown
                      .filter((i) => i.groupName === gname)
                      .map((it) => (
                        <li key={it.id} className="flex flex-wrap items-center gap-3 p-4">
                          <span
                            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                              it.kind === "file" ? "bg-accent/10 text-accent" : "bg-ink/[0.06] text-muted"
                            }`}
                          >
                            <Icon name={it.kind === "file" ? "doc" : "pencil"} size={16} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[13.5px] font-bold">{it.label}</span>
                              {it.isShared && <span className="badge bg-success/10 text-success">ارسال شده</span>}
                            </div>
                            {it.kind === "file" ? (
                              <a
                                href={fileUrl(it.fileUrl!) || "#"}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-0.5 block truncate text-[11px] text-accent hover:underline"
                                dir="ltr"
                              >
                                {it.fileName}
                              </a>
                            ) : (
                              <p className="mt-0.5 truncate text-[11px] text-muted" dir="auto">
                                {it.value || "—"}
                              </p>
                            )}
                          </div>
                          {it.kind === "info" && (
                            <button className="btn-ghost btn-sm" onClick={() => startEdit(it)}>
                              <Icon name="pencil" size={13} />
                              ویرایش
                            </button>
                          )}
                          <button className="btn-danger btn-sm" onClick={() => remove(it)}>
                            <Icon name="trash" size={13} />
                          </button>
                        </li>
                      ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>

        {/* ================= فرم افزودن ================= */}
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <div className="card space-y-3 p-4">
            <h2 className="flex items-center gap-2 text-xs font-black">
              <Icon name={editing ? "pencil" : "plus"} size={15} className="text-accent" />
              {editing ? "ویرایش قلم" : "افزودن به بانک مدارک"}
            </h2>

            <div>
              <label className="label">گروه</label>
              <input
                className="input"
                placeholder="مثلا: اطلاعات هویتی"
                list="vault-groups"
                value={form.groupName}
                onChange={(e) => setForm({ ...form, groupName: e.target.value })}
              />
              <datalist id="vault-groups">
                {(groups ?? []).map((g) => (
                  <option key={g.name} value={g.name} />
                ))}
                {SUGGESTED.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="label">عنوان</label>
              <input
                className="input"
                placeholder="مثلا: کد ملی"
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
              />
            </div>

            <div>
              <label className="label">مقدار</label>
              <textarea
                className="input min-h-[80px]"
                placeholder="مثلا: ۰۰۱۲۳۴۵۶۷۸"
                value={form.value}
                onChange={(e) => setForm({ ...form, value: e.target.value })}
              />
            </div>

            <div className="divider" />

            <div>
              <label className="label">یا بارگذاری فایل مدرک</label>
              <input
                ref={fileRef}
                type="file"
                className="input py-2 text-[12px]"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  if (e.target.files?.[0]) setForm({ ...form, label: form.label || e.target.files[0].name });
                }}
              />
              {file && (
                <div className="mt-2 flex items-center gap-2 text-[11px] text-muted">
                  <Icon name="doc" size={13} />
                  <span className="truncate">{file.name}</span>
                  <button
                    className="text-danger"
                    onClick={() => {
                      setFile(null);
                      if (fileRef.current) fileRef.current.value = "";
                    }}
                  >
                    حذف
                  </button>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                className="btn-primary flex-1"
                disabled={busy || (!file && form.label.trim().length < 2)}
                onClick={save}
              >
                <Icon name="check" size={15} />
                {editing ? "ذخیره" : "افزودن"}
              </button>
              {editing && (
                <button className="btn-ghost" onClick={resetForm}>
                  انصراف
                </button>
              )}
            </div>
            <p className="text-[10px] leading-6 text-muted">
              اطلاعات این بانک فقط در اختیار شماست و اپراتور فقط وقتی می‌بیند که خودتان برایش بفرستید.
            </p>
          </div>
        </aside>
      </div>

      {/* ================= فرستادن به اپراتور ================= */}
      {shareOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-3 backdrop-blur-sm sm:items-center">
          <div className="card max-h-[85vh] w-full max-w-lg overflow-y-auto p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-black">
                <Icon name="send" size={16} className="text-accent" />
                فرستادن به اپراتور
              </h2>
              <button className="btn-ghost btn-icon" onClick={() => setShareOpen(false)}>
                <Icon name="x" size={16} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="label">سفارش مقصد</label>
                {orders.length === 0 ? (
                  <p className="text-[11px] text-muted">هنوز سفارشی ندارید؛ اول یک سفارش ثبت کنید.</p>
                ) : (
                  <select className="input" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                    <option value="">— انتخاب سفارش —</option>
                    {orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <span className="label">قلم‌هایی که ارسال می‌شوند</span>
                <div className="nav-scroll max-h-56 space-y-1 rounded-xl border border-line p-2">
                  {all.length === 0 && <p className="p-2 text-[11px] text-muted">بانک مدارک خالی است</p>}
                  {all.map((it) => (
                    <label
                      key={it.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-[12px] hover:bg-ink/[0.04]"
                    >
                      <input
                        type="checkbox"
                        checked={picked.includes(it.id)}
                        onChange={(e) =>
                          setPicked((p) => (e.target.checked ? [...p, it.id] : p.filter((x) => x !== it.id)))
                        }
                      />
                      <Icon
                        name={it.kind === "file" ? "doc" : "tag"}
                        size={14}
                        className="shrink-0 text-muted"
                      />
                      <span className="truncate font-bold">{it.label}</span>
                      <span className="mr-auto shrink-0 text-[10px] text-muted">{it.groupName}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  className="btn-primary flex-1"
                  disabled={busy || !orderId || !picked.length}
                  onClick={share}
                >
                  ارسال {picked.length ? `(${picked.length.toLocaleString("fa-IR")} قلم)` : ""}
                </button>
                <button className="btn-ghost" onClick={() => setShareOpen(false)}>
                  انصراف
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
