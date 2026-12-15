"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Empty, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import { noticeDate, tehranDateTimeInput } from "@/lib/announcementSchedule";
import type { Announcement } from "@/lib/publicApi";
import { faDate } from "@/lib/types";

interface Ann extends Announcement {
  isPublished: boolean;
  isPublic: boolean;
  createdAt: string | null;
}

const EMPTY = {
  title: "",
  body: "",
  level: "info" as Ann["level"],
  link: "",
  linkLabel: "",
  startsAt: "",
  deadlineAt: "",
  sourceName: "",
  sourceUrl: "",
  isPublished: true,
  isPublic: true,
};

const LEVELS: { key: Ann["level"]; label: string; hint: string }[] = [
  { key: "info", label: "اطلاع", hint: "خبر خنثی و عمومی" },
  { key: "success", label: "خبر خوش", hint: "تغییر به نفع کاربر" },
  { key: "warn", label: "هشدار", hint: "نیاز به توجه کاربر" },
  { key: "danger", label: "مهم", hint: "اختلال یا فوریت بالا" },
];

const TONE: Record<string, string> = {
  info: "bg-accent/10 text-accent",
  success: "bg-success/10 text-success",
  warn: "bg-warn/10 text-warn",
  danger: "bg-danger/10 text-danger",
};

export default function AdminAnnouncementsPage() {
  const [rows, setRows] = useState<Ann[] | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = () => {
    api
      .get<Ann[]>("/api/admin/announcements")
      .then(setRows)
      .catch((e) => {
        setError(e.message);
        setRows([]);
      });
  };
  useEffect(load, []);

  const save = async () => {
    if (form.title.trim().length < 5) {
      setError("عنوان اطلاعیه حداقل ۵ حرف باشد");
      return;
    }
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const payload = {
        title: form.title.trim(),
        body: form.body.trim(),
        level: form.level,
        link: form.link.trim() || null,
        linkLabel: form.linkLabel.trim() || null,
        startsAt: form.startsAt || null,
        deadlineAt: form.deadlineAt || null,
        sourceName: form.sourceName.trim() || null,
        sourceUrl: form.sourceUrl.trim() || null,
        isPublished: form.isPublished,
        isPublic: form.isPublic,
      };
      if (editing) {
        await api.patch(`/api/admin/announcements/${editing}`, payload);
        setMsg("اطلاعیه بروزرسانی شد");
      } else {
        await api.post("/api/admin/announcements", payload);
        setMsg(form.isPublished ? "اطلاعیه منتشر شد" : "پیش‌نویس ذخیره شد");
      }
      setForm({ ...EMPTY });
      setEditing(null);
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (a: Ann) => {
    try {
      await api.patch(`/api/admin/announcements/${a.id}`, {
        isPublished: !a.isPublished,
      });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const remove = async (a: Ann) => {
    if (!confirm(`اطلاعیه «${a.title}» حذف شود؟`)) return;
    try {
      await api.del(`/api/admin/announcements/${a.id}`);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const startEdit = (a: Ann) => {
    setForm({
      title: a.title,
      body: a.body,
      level: a.level,
      link: a.link ?? "",
      linkLabel: a.linkLabel ?? "",
      startsAt: tehranDateTimeInput(a.startsAt),
      deadlineAt: tehranDateTimeInput(a.deadlineAt),
      sourceName: a.sourceName ?? "",
      sourceUrl: a.sourceUrl ?? "",
      isPublished: a.isPublished,
      isPublic: a.isPublic,
    });
    setEditing(a.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-5">
      <header>
        <h1 className="page-title flex items-center gap-2">
          <Icon name="bell" size={22} className="text-accent" />
          اطلاعیه‌ها
        </h1>
        <p className="mt-1 text-xs leading-6 text-muted">
          برای نمایش خبر ثبت‌نام یا آزمون در سایت، منبع آن را وارد کنید و نمایش عمومی را فعال کنید.
        </p>
      </header>

      {msg && <Alert tone="success">{msg}</Alert>}
      {error && <Alert>{error}</Alert>}

      {/* فرم */}
      <div className="card space-y-3 p-5">
        <h2 className="text-sm font-bold">
          {editing ? "ویرایش اطلاعیه" : "اطلاعیه جدید"}
        </h2>

        <input
          aria-label="عنوان"
          className="input"
          placeholder="عنوان اطلاعیه، مانند «ثبت‌نام آزمون زبان»"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />

        <textarea
          aria-label="متن"
          className="input min-h-[90px]"
          placeholder="متن اطلاعیه (اختیاری) — توضیح کوتاه خبر"
          value={form.body}
          onChange={(e) => setForm({ ...form, body: e.target.value })}
        />

        <div>
          <span className="mb-1.5 block text-[13px] font-bold text-muted">
            سطح اطلاعیه
          </span>
          <div className="grid gap-2 sm:grid-cols-4">
            {LEVELS.map((l) => (
              <button
                key={l.key}
                onClick={() => setForm({ ...form, level: l.key })}
                className={`rounded-lg border p-2.5 text-right transition-colors ${
                  form.level === l.key
                    ? "border-accent bg-accent/10"
                    : "border-line hover:bg-ink/[0.02]"
                }`}
              >
                <div className="text-[13px] font-bold">{l.label}</div>
                <div className="mt-0.5 text-[12px] leading-4 text-muted">
                  {l.hint}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <input
            aria-label="نشانی لینک"
            className="input"
            placeholder="لینک مقصد (اختیاری) — مثلاً /services/amvr-maliati"
            dir="ltr"
            value={form.link}
            onChange={(e) => setForm({ ...form, link: e.target.value })}
          />
          <input
            aria-label="عنوان لینک"
            className="input"
            placeholder="متن دکمه لینک (اختیاری) — مثلاً: مشاهده خدمات"
            value={form.linkLabel}
            onChange={(e) => setForm({ ...form, linkLabel: e.target.value })}
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-[13px] font-bold text-muted">زمان‌بندی به وقت تهران</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-sm">
              زمان شروع
              <input
                type="datetime-local"
                step="1"
                dir="ltr"
                className="input mt-1"
                value={form.startsAt}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
              />
            </label>
            <label className="text-sm">
              پایان مهلت
              <input
                type="datetime-local"
                step="1"
                dir="ltr"
                className="input mt-1"
                value={form.deadlineAt}
                onChange={(e) => setForm({ ...form, deadlineAt: e.target.value })}
              />
            </label>
          </div>
        </fieldset>

        <div className="grid gap-2 sm:grid-cols-2">
          <input
            aria-label="نشانی منبع"
            className="input"
            type="url"
            dir="ltr"
            maxLength={1000}
            placeholder="https://"
            value={form.sourceUrl}
            onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
          />
          <input
            aria-label="نام منبع"
            className="input"
            maxLength={120}
            placeholder="نام منبع خبر"
            value={form.sourceName}
            onChange={(e) => setForm({ ...form, sourceName: e.target.value })}
          />
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-[15px]">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(e) =>
                setForm({ ...form, isPublished: e.target.checked })
              }
            />
            انتشار و اطلاع‌رسانی فوری
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[15px]">
            <input
              type="checkbox"
              checked={form.isPublic}
              onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
            />
            نمایش در صفحه عمومی سایت
          </label>
        </div>

        <div className="flex gap-2">
          <button className="btn-primary flex-1" disabled={busy} onClick={save}>
            <Icon name="send" size={15} />
            {editing ? "ذخیره تغییرات" : "انتشار اطلاعیه"}
          </button>
          {editing && (
            <button
              className="btn-ghost"
              onClick={() => {
                setEditing(null);
                setForm({ ...EMPTY });
              }}
            >
              انصراف
            </button>
          )}
        </div>
      </div>

      {/* لیست */}
      {rows === null ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty text="اطلاعیه‌ای ثبت نشده است" />
      ) : (
        <div className="space-y-2">
          {rows.map((a) => (
            <div
              key={a.id}
              className={`card space-y-2 p-4 ${!a.isPublished ? "opacity-60" : ""}`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-bold">{a.title}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className={`badge ${TONE[a.level]}`}>
                    {LEVELS.find((l) => l.key === a.level)?.label ?? a.level}
                  </span>
                  <span
                    className={`badge ${
                      a.isPublished
                        ? "bg-success/10 text-success"
                        : "bg-muted/10 text-muted"
                    }`}
                  >
                    {a.isPublished ? "منتشر شده" : "پیش‌نویس"}
                  </span>
                </div>
              </div>
              {a.body && (
                <p className="line-clamp-2 text-xs leading-6 text-muted">
                  {a.body}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
                <span>{a.deadlineAt ? `پایان مهلت ${noticeDate(a.deadlineAt)}` : faDate(a.publishedAt ?? a.createdAt)}</span>
                <span className="flex items-center gap-2">
                  {a.link && (
                    <span className="truncate text-accent" dir="ltr">
                      {a.link}
                    </span>
                  )}
                  {a.isPublic ? "عمومی" : "فقط پنل"}
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  className="btn-ghost flex-1 !py-1.5 text-xs"
                  onClick={() => startEdit(a)}
                >
                  ویرایش
                </button>
                <button
                  className="btn-ghost flex-1 !py-1.5 text-xs"
                  onClick={() => toggle(a)}
                >
                  {a.isPublished ? "لغو انتشار" : "انتشار"}
                </button>
                <button
                  className="btn-danger flex-1 !py-1.5 text-xs"
                  onClick={() => remove(a)}
                >
                  حذف
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
