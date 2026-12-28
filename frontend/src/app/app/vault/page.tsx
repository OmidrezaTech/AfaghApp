"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { Alert, Empty, FilterTabs, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import PageHeading from "@/components/PageHeading";
import VaultPicker from "@/components/VaultPicker";
import { faDate } from "@/lib/types";
import { normalizeSearch } from "@/lib/servicePresentation";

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
const SUGGESTED = [
  "اطلاعات هویتی",
  "اطلاعات تماس",
  "اطلاعات بانکی",
  "اطلاعات خودرو",
  "مدارک",
  "سایر",
];

export default function VaultPage() {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const saveLock = useRef(false);
  // بانک مدارک دو بخش است: متن‌های مهم و فایل‌های مهم
  const [section, setSection] = useState<"texts" | "files">("texts");

  // فرم افزودن/ویرایش
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState({ label: "", value: "", groupName: "" });
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // ارسال به گفتگوی سفارش
  const [shareOpen, setShareOpen] = useState(false);

  const load = useCallback(
    () =>
      api
        .get<{ items: VaultItem[]; groups: Group[] }>("/api/vault")
        .then((r) => {
          setGroups(r.groups);
          if (r.groups.length)
            setForm((f) => f.groupName ? f : ({ ...f, groupName: r.groups[0].name }));
        })
        .catch((e) => {
          setErr(e.message);
          setGroups([]);
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  const all = useMemo(() => (groups ?? []).flatMap((g) => g.items), [groups]);
  const texts = useMemo(() => all.filter((i) => i.kind === "info"), [all]);
  const files = useMemo(() => all.filter((i) => i.kind === "file"), [all]);

  const shown = useMemo(() => {
    let list = section === "files" ? files : texts;
    if (group) list = list.filter((i) => i.groupName === group);
    if (q.trim()) {
      const s = normalizeSearch(q);
      list = list.filter((i) => normalizeSearch(i.label).includes(s) || normalizeSearch(i.value).includes(s) || normalizeSearch(i.fileName ?? "").includes(s));
    }
    return list;
  }, [section, texts, files, group, q]);

  const groupsOfSection = useMemo(
    () =>
      Array.from(
        new Set((section === "files" ? files : texts).map((i) => i.groupName)),
      ),
    [section, texts, files],
  );

  const resetForm = () => {
    setEditing(null);
    setForm({ label: "", value: "", groupName: groups?.[0]?.name ?? "" });
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  /** تعویض بخش بانک مدارک — فرم پایین هم متناسب با بخش انتخابی عوض می‌شود */
  const switchSection = (next: "texts" | "files") => {
    if (saveLock.current) return;
    if (next === section) return;
    if ((file || editing !== null || form.label.trim() || form.value.trim()) &&
        !confirm("تغییر بخش، فرم ذخیره‌نشده را پاک می‌کند. ادامه می‌دهید؟")) return;
    setSection(next);
    setGroup("");
    resetForm();
  };

  const save = async () => {
    if (saveLock.current) return;
    saveLock.current = true;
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
      saveLock.current = false;
      setBusy(false);
    }
  };

  const remove = async (it: VaultItem) => {
    if (saveLock.current || !confirm(`«${it.label}» از بانک مدارک حذف شود؟`)) return;
    try {
      await api.del(`/api/vault/${it.id}`);
      if (editing === it.id) resetForm();
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const startEdit = (it: VaultItem) => {
    if (saveLock.current || it.kind === "file") return;
    setSection("texts");
    setEditing(it.id);
    setForm({ label: it.label, value: it.value, groupName: it.groupName });
    setFile(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** باز کردن فرستادن به اپراتور (مودال بانک مدارک با انتخاب سفارش) */
  const openShare = () => setShareOpen(true);

  return (
    <div className="vault-page has-floating-action space-y-5">
      <div>
        <PageHeading icon="archive">بانک مدارک</PageHeading>
        <button
          type="button"
          className="workspace-floating-action"
          onClick={openShare}
        >
          <Icon name="send" size={15} />
          فرستادن به اپراتور
        </button>
      </div>

      {/* دو بخش بانک مدارک */}
      <div className="vault-section-switch">
        <FilterTabs
          value={section}
          onChange={switchSection}
          label="بخش‌های بانک مدارک"
          items={[
            {
              value: "texts",
              label: (
                <>
                  متن‌های مهم{" "}
                  <span>({texts.length.toLocaleString("fa-IR")})</span>
                </>
              ),
            },
            {
              value: "files",
              label: (
                <>
                  فایل‌های مهم{" "}
                  <span>({files.length.toLocaleString("fa-IR")})</span>
                </>
              ),
            },
          ]}
        />
        <p className="vault-section-hint">
          {section === "texts"
            ? "متن‌های ثابت شما (کد ملی، شماره‌حساب، ...) که با عنوان و مقدار نگه‌داری می‌شوند."
            : "فایل‌های آپلودشده (تصویر کارت ملی، ...) که بدون آپلود دوباره فرستاده می‌شوند."}
        </p>
      </div>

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
                aria-label="جستجو"
                className="input pr-9"
                placeholder={
                  section === "texts"
                    ? "جستجو در متن‌های مهم…"
                    : "جستجو در فایل‌های مهم…"
                }
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            {groupsOfSection.length > 1 && (
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setGroup("")}
                  className={`chip ${!group ? "chip-active" : ""}`}
                >
                  همه (
                  {(section === "files" ? files : texts).length.toLocaleString(
                    "fa-IR",
                  )}
                  )
                </button>
                {groupsOfSection.map((g) => (
                  <button
                    key={g}
                    onClick={() => setGroup(group === g ? "" : g)}
                    className={`chip ${group === g ? "chip-active" : ""}`}
                  >
                    {g}
                    <span className="opacity-60">
                      {(section === "files" ? files : texts)
                        .filter((i) => i.groupName === g)
                        .length.toLocaleString("fa-IR")}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {groups === null ? (
            <Spinner />
          ) : shown.length === 0 ? (
            <Empty
              text={
                section === "texts"
                  ? "هنوز متن مهمی ثبت نکرده‌اید — از فرم کنار صفحه اولین قلم را بنویسید"
                  : "هنوز فایلی آپلود نکرده‌اید — از فرم کنار صفحه مدرک اضافه کنید"
              }
            />
          ) : (
            <div className="space-y-4">
              {Array.from(new Set(shown.map((i) => i.groupName))).map(
                (gname) => (
                  <section key={gname} className="card overflow-hidden p-0">
                    <header className="flex items-center justify-between border-b border-line bg-panel2 px-4 py-3">
                      <span className="text-xs font-semibold">{gname}</span>
                      <span className="badge bg-ink/[0.06] text-muted">
                        {shown
                          .filter((i) => i.groupName === gname)
                          .length.toLocaleString("fa-IR")}{" "}
                        قلم
                      </span>
                    </header>
                    <ul className="divide-y divide-line">
                      {shown
                        .filter((i) => i.groupName === gname)
                        .map((it) => (
                          <li
                            key={it.id}
                            className="flex flex-wrap items-center gap-3 p-4"
                          >
                            <span
                              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                it.kind === "file"
                                  ? "bg-accent/10 text-accent"
                                  : "bg-ink/[0.06] text-muted"
                              }`}
                            >
                              <Icon
                                name={it.kind === "file" ? "doc" : "pencil"}
                                size={16}
                              />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13.5px] font-bold">
                                  {it.label}
                                </span>
                                {it.isShared && (
                                  <span className="badge bg-success/10 text-success">
                                    ارسال شده
                                  </span>
                                )}
                              </div>
                              {it.kind === "file" ? (
                                <a
                                  href={fileUrl(it.fileUrl!) || "#"}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-0.5 block truncate text-[13px] text-accent hover:underline"
                                  dir="ltr"
                                >
                                  {it.fileName}
                                </a>
                              ) : (
                                <p
                                  className="mt-0.5 truncate text-[13px] text-muted"
                                  dir="auto"
                                >
                                  {it.value || "—"}
                                </p>
                              )}
                            </div>
                            {it.kind === "info" && (
                              <button
                                className="btn-ghost btn-sm"
                                onClick={() => startEdit(it)}
                              >
                                <Icon name="pencil" size={13} />
                                ویرایش
                              </button>
                            )}
                            <button
                              className="btn-danger btn-sm"
                              aria-label={`حذف ${it.label}`}
                              onClick={() => remove(it)}
                            >
                              <Icon name="trash" size={13} />
                            </button>
                          </li>
                        ))}
                    </ul>
                  </section>
                ),
              )}
            </div>
          )}
        </div>

        {/* ================= فرم افزودن ================= */}
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <div className="card space-y-3 p-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold">
              <Icon
                name={editing ? "pencil" : section === "files" ? "doc" : "tag"}
                size={15}
                className="text-accent"
              />
              {editing
                ? "ویرایش قلم"
                : section === "files"
                  ? "افزودن فایل مهم"
                  : "افزودن متن مهم"}
            </h2>

            <div>
              <label className="field">
                <span className="label">گروه</span>
                <input
                  className="input"
                  placeholder="مثلا: اطلاعات هویتی"
                  list="vault-groups"
                  value={form.groupName}
                  onChange={(e) =>
                    setForm({ ...form, groupName: e.target.value })
                  }
                />
              </label>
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
              <label className="field">
                <span className="label">عنوان</span>
                <input
                  className="input"
                  placeholder={
                    section === "files"
                      ? "مثلا: تصویر کارت ملی"
                      : "مثلا: کد ملی"
                  }
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                />
              </label>
            </div>

            {/* در بخش فایل‌ها فقط آپلود؛ در بخش متن‌ها فقط مقدار */}
            {section === "files" ? (
              <div>
                <label className="field">
                  <span className="label">فایل مدرک</span>
                  <input
                    ref={fileRef}
                    type="file"
                    className="input py-2 text-[14px]"
                    onChange={(e) => {
                      setFile(e.target.files?.[0] ?? null);
                      if (e.target.files?.[0])
                        setForm({
                          ...form,
                          label: form.label || e.target.files[0].name,
                        });
                    }}
                  />
                </label>
                {file && (
                  <div className="mt-2 flex items-center gap-2 text-[13px] text-muted">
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
            ) : (
              <div>
                <label className="field">
                  <span className="label">مقدار</span>
                  <textarea
                    className="input min-h-[80px]"
                    placeholder="مثلا: ۰۰۱۲۳۴۵۶۷۸"
                    value={form.value}
                    onChange={(e) =>
                      setForm({ ...form, value: e.target.value })
                    }
                  />
                </label>
              </div>
            )}

            <div className="flex gap-2">
              <button
                className="btn-primary flex-1"
                disabled={
                  busy ||
                  (section === "files"
                    ? !file || form.label.trim().length < 2
                    : form.label.trim().length < 2)
                }
                onClick={save}
              >
                <Icon name="check" size={15} />
                {busy ? "در حال ذخیره..." : editing ? "ذخیره" : "افزودن"}
              </button>
              {editing && (
                <button className="btn-ghost" disabled={busy} onClick={resetForm}>
                  انصراف
                </button>
              )}
            </div>
            <p className="text-[12px] leading-6 text-muted">
              اطلاعات این بانک فقط در اختیار شماست و اپراتور فقط وقتی می‌بیند که
              خودتان برایش بفرستید.
            </p>
          </div>
        </aside>
      </div>

      {/* ================= فرستادن به اپراتور ================= */}
      <VaultPicker
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        onSent={(messages) => {
          setMsg(
            `${messages.length.toLocaleString("fa-IR")} قلم با عنوان و مشخصات برای طرف سفارش ارسال شد`,
          );
          load();
        }}
      />
    </div>
  );
}
