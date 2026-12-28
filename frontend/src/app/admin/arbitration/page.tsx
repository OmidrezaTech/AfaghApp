"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, fileUrl } from "@/lib/api";
import { Alert, Empty, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import { faDate, money } from "@/lib/types";

/** یک پرونده شکایت از دید بازرس */
interface CaseRow {
  id: number;
  orderId: number;
  orderTitle: string | null;
  orderStatus: string | null;
  orderAmount: number;
  operatorAmount: number;
  commission: number;
  reason: string;
  status: string;
  filedById: number;
  filedByName: string | null;
  filedByRole: string | null;
  filedByPhone: string | null;
  againstUserId: number | null;
  againstName: string | null;
  againstRole: string | null;
  againstPhone: string | null;
  customerId: number | null;
  customerName: string | null;
  customerPhone: string | null;
  operatorId: number | null;
  operatorName: string | null;
  operatorPhone: string | null;
  defenseText: string | null;
  defenseByName: string | null;
  defenseAt: string | null;
  verdict: string | null;
  outcome: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  messageCount: number;
  createdAt: string | null;
  /** اقلام فاکتور برای داوری قلم‌به‌قلم */
  invoiceItems?: {
    invoiceItemId: number;
    title: string;
    quantity: number;
    unitPrice: number;
    total: number;
    note: string;
    verdict: string | null;
    operatorPercent: number | null;
    operatorShare: number | null;
    customerShare: number | null;
    verdictNote: string | null;
  }[];
}

/** پیام گفتگوی سفارش شکایتی (فقط‌خواندنی برای بازرس) */
interface ChatMsg {
  id: number;
  senderId: number;
  senderName: string | null;
  senderRole: string | null;
  body: string;
  fileUrl: string | null;
  fileName: string | null;
  kind: string | null;
  createdAt: string | null;
}

const STATUS_FA: Record<string, string> = {
  open: "ثبت شده",
  under_review: "در حال بررسی",
  resolved: "رسیدگی‌شده",
  rejected: "رد شده",
};

const ROLE_FA: Record<string, string> = {
  customer: "مشتری",
  operator: "اپراتور",
  institute_manager: "مدیر موسسه",
  support: "کارمند",
  admin: "مالک",
};

const FILTERS: { key: string; label: string }[] = [
  { key: "", label: "همه" },
  { key: "open", label: "باز" },
  { key: "under_review", label: "در حال بررسی" },
  { key: "resolved", label: "رسیدگی‌شده" },
  { key: "rejected", label: "رد شده" },
];

function scoreTone(s: string) {
  return s === "resolved"
    ? "bg-success/10 text-success"
    : s === "rejected"
      ? "bg-muted/10 text-muted"
      : s === "under_review"
        ? "bg-warn/10 text-warn"
        : "bg-danger/10 text-danger";
}

export default function AdminArbitrationPage() {
  const [rows, setRows] = useState<CaseRow[] | null>(null);
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  const load = useCallback(() => {
    const params = new URLSearchParams();
    if (filter) params.set("status", filter);
    if (q.trim()) params.set("q", q.trim());
    api
      .get<CaseRow[]>(`/api/admin/arbitration?${params.toString()}`)
      .then(setRows)
      .catch((e) => {
        setError(e.message);
        setRows([]);
      });
  }, [filter, q]);

  useEffect(() => {
    load();
  }, [load]);

  // به‌روزرسانی خودکار وقتی دفاعیه/رأی جدید ثبت شد
  useEffect(() => {
    const refresh = () => load();
    const evts = ["afagh:complaint:defense", "afagh:staff:refresh"];
    evts.forEach((e) => window.addEventListener(e, refresh));
    return () => evts.forEach((e) => window.removeEventListener(e, refresh));
  }, [load]);

  const counts = useMemo(() => {
    const acc: Record<string, number> = {};
    for (const r of rows ?? []) acc[r.status] = (acc[r.status] ?? 0) + 1;
    return acc;
  }, [rows]);

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setError("");
    setOk("");
    try {
      await fn();
      setOk(msg);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (!rows) return <Spinner />;

  return (
    <div className="arbitration-workspace space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Icon name="badge" size={22} className="text-accent" />
            بازرسی و داوری
          </h1>
          <p className="mt-1 text-xs leading-6 text-muted">
            بررسی پرونده شکایت، مشاهده پیام‌های سفارش شکایتی و صدور رأی نهایی
          </p>
        </div>
        <span className="badge bg-accent/10 text-accent">
          {rows.length.toLocaleString("fa-IR")} پرونده
        </span>
      </header>

      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      {/* فیلترها */}
      <div className="card space-y-3 p-4">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`chip ${filter === f.key ? "chip-active" : ""}`}
            >
              {f.label}
              {counts[f.key] ? (
                <span className="opacity-60">
                  ({counts[f.key].toLocaleString("fa-IR")})
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <div className="relative">
          <input
            aria-label="جستجو"
            className="input pr-9"
            placeholder="جستجو: شماره پرونده، نام طرفین، عنوان سفارش…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted">
            <Icon name="search" size={16} />
          </span>
        </div>
      </div>

      {rows.length === 0 ? (
        <Empty text="پرونده‌ای با این فیلتر وجود ندارد" />
      ) : (
        <div className="space-y-3">
          {rows.map((c) => (
            <CaseCard
              key={c.id}
              c={c}
              expanded={openId === c.id}
              onToggle={() => setOpenId(openId === c.id ? null : c.id)}
              onAct={act}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** کارت یک پرونده + بخش بازشونده با پیام‌ها و فرم رأی */
function CaseCard({
  c,
  expanded,
  onToggle,
  onAct,
}: {
  c: CaseRow;
  expanded: boolean;
  onToggle: () => void;
  onAct: (fn: () => Promise<unknown>, msg: string) => Promise<void>;
}) {
  const closed = c.status === "resolved" || c.status === "rejected";

  return (
    <div className="card overflow-hidden p-0">
      {/* سربرگ پرونده */}
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="flex w-full items-start gap-3 p-4 text-right transition-colors hover:bg-ink/[0.02]"
      >
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">پرونده #{c.id}</span>
            <span className="badge bg-line/60 text-muted">
              سفارش #{c.orderId}
            </span>
            <span className={`badge ${scoreTone(c.status)}`}>
              {STATUS_FA[c.status] ?? c.status}
            </span>
            {c.messageCount > 0 && (
              <span className="badge bg-accent/10 text-accent">
                {c.messageCount.toLocaleString("fa-IR")} پیام
              </span>
            )}
          </div>
          <p className="line-clamp-2 text-xs leading-6">{c.reason}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
            <span>
              شاکی: <span className="text-ink">{c.filedByName ?? "—"}</span>
              <span className="opacity-70">
                {" "}
                ({ROLE_FA[c.filedByRole ?? ""] ?? c.filedByRole})
              </span>
            </span>
            <span className="text-line">|</span>
            <span>
              طرف مقابل:{" "}
              <span className="text-ink">{c.againstName ?? "—"}</span>
            </span>
            <span className="text-line">|</span>
            <span>{money(c.orderAmount)}</span>
            <span className="text-line">|</span>
            <span>{faDate(c.createdAt)}</span>
          </div>
        </div>
        <Icon
          name="down"
          size={18}
          className={`mt-1 shrink-0 text-muted transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      {/* جزئیات */}
      {expanded && (
        <div className="space-y-4 border-t border-line bg-panel2/40 p-4">
          {/* طرفین */}
          <div className="grid gap-3 sm:grid-cols-2">
            <PartyCard
              title="شاکی"
              name={c.filedByName}
              phone={c.filedByPhone}
              role={c.filedByRole}
              reason={c.reason}
              tone="danger"
            />
            <PartyCard
              title="طرف مقابل"
              name={c.againstName}
              phone={c.againstPhone ?? null}
              role={c.againstRole}
              defense={c.defenseText}
              defenseBy={c.defenseByName}
              defenseAt={c.defenseAt}
              tone="accent"
            />
          </div>

          {/* اقلام فاکتور — مبنای داوری */}
          {(c.invoiceItems ?? []).length > 0 && (
            <div className="card p-4">
              <div className="mb-2 text-xs font-bold">
                اقلام فاکتور (مبنای داوری)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-line text-muted">
                      <th className="py-1.5 text-right font-normal">قلم</th>
                      <th className="py-1.5 text-right font-normal">تعداد</th>
                      <th className="py-1.5 text-right font-normal">مبلغ</th>
                      {closed && (
                        <th className="py-1.5 text-right font-normal">نتیجه</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {(c.invoiceItems ?? []).map((it) => (
                      <tr key={it.invoiceItemId} className="border-b border-line/50">
                        <td className="py-1.5 font-bold">{it.title}</td>
                        <td className="py-1.5">{it.quantity.toLocaleString("fa-IR")}</td>
                        <td className="py-1.5 font-bold text-warn">
                          {money(it.total)}
                        </td>
                        {closed && (
                          <td className="py-1.5">
                            {it.verdict === "disputed" ? (
                              <span className="text-warn">
                                مورد شکایت · {it.operatorPercent}٪ اپراتور
                              </span>
                            ) : (
                              <span className="text-success">درست</span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* اطلاعات سفارش */}
          <div className="card p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold">اطلاعات سفارش</span>
              <Link
                href={`/admin/orders?q=${c.orderId}`}
                className="text-[13px] text-accent hover:underline"
              >
                مشاهده سفارش
              </Link>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-4">
              <div>
                <dt className="text-muted">عنوان</dt>
                <dd className="font-bold">{c.orderTitle ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-muted">مبلغ کل</dt>
                <dd className="font-bold">{money(c.orderAmount)}</dd>
              </div>
              <div>
                <dt className="text-muted">سهم اپراتور</dt>
                <dd className="font-bold">{money(c.operatorAmount)}</dd>
              </div>
              <div>
                <dt className="text-muted">کمیسیون</dt>
                <dd className="font-bold">{money(c.commission)}</dd>
              </div>
            </dl>
          </div>

          {/* پیام‌های گفتگوی سفارش شکایتی */}
          <ChatEvidence
            complaintId={c.id}
            customerId={c.customerId}
            operatorId={c.operatorId}
          />

          {/* رأی */}
          {closed ? (
            <div className="card space-y-1.5 border-success/40 bg-success/5 p-4">
              <span className="text-xs font-bold text-success">رأی صادر شده</span>
              {c.verdict && <p className="text-xs leading-6">{c.verdict}</p>}
              {/* نتیجه تقسیم مبلغ بر اساس آیتم‌های فاکتور */}
              {(c.invoiceItems ?? []).some((it) => it.verdict) && (
                <div className="mt-2 space-y-1 rounded-lg bg-panel p-2 text-[13px]">
                  {(c.invoiceItems ?? [])
                    .filter((it) => it.verdict === "disputed")
                    .map((it) => (
                      <div
                        key={it.invoiceItemId}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="font-bold">{it.title}</span>
                        <span className="text-muted">
                          سهم اپراتور {money(it.operatorShare ?? 0)} · برگشت به مشتری{" "}
                          {money(it.customerShare ?? 0)}
                        </span>
                      </div>
                    ))}
                </div>
              )}
              <span className="text-[13px] text-muted">
                {c.decidedByName ?? "—"} · {faDate(c.decidedAt)}
              </span>
            </div>
          ) : (
            <ItemDecisionPanel c={c} onAct={onAct} />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * پنل داوری بر اساس اقلام فاکتور.
 *
 * داور (مالک) گفتگو و خروجی را بررسی می‌کند و برای هر قلم فاکتور تعیین
 * می‌کند که درست انجام شده یا مورد شکایت است. برای قلم‌های مورد شکایت،
 * درصدی از همان قلم به اپراتور می‌رسد و باقی‌مانده به مشتری برمی‌گردد.
 */
function ItemDecisionPanel({
  c,
  onAct,
}: {
  c: CaseRow;
  onAct: (fn: () => Promise<unknown>, msg: string) => Promise<void>;
}) {
  const items = c.invoiceItems ?? [];
  // وضعیت هر قلم: ok = درست انجام شده | disputed = مورد شکایت
  const [verdicts, setVerdicts] = useState<Record<number, "ok" | "disputed">>(() => {
    const init: Record<number, "ok" | "disputed"> = {};
    for (const it of items) init[it.invoiceItemId] = (it.verdict as "ok" | "disputed") ?? "ok";
    return init;
  });
  const [percents, setPercents] = useState<Record<number, number>>(() => {
    const init: Record<number, number> = {};
    for (const it of items) init[it.invoiceItemId] = it.operatorPercent ?? 0;
    return init;
  });
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const disputedCount = items.filter((it) => verdicts[it.invoiceItemId] === "disputed").length;

  const setVerdict = (id: number, v: "ok" | "disputed") =>
    setVerdicts((p) => ({ ...p, [id]: v }));
  const setPercent = (id: number, n: number) =>
    setPercents((p) => ({ ...p, [id]: Math.min(100, Math.max(0, n)) }));

  const submit = async () => {
    if (text.trim().length < 10) {
      alert("توضیح رأی را کامل بنویسید (حداقل ۱۰ کاراکتر)");
      return;
    }
    setBusy(true);
    await onAct(
      () =>
        api.post(`/api/admin/arbitration/${c.id}/decision`, {
          verdict: text.trim(),
          items: items.map((it) => ({
            invoiceItemId: it.invoiceItemId,
            verdict: verdicts[it.invoiceItemId] ?? "ok",
            operatorPercent: percents[it.invoiceItemId] ?? 100,
            note: notes[it.invoiceItemId] ?? "",
          })),
        }),
      "رأی صادر و مبلغ بین طرفین تقسیم شد",
    );
    setText("");
    setBusy(false);
  };

  return (
    <div className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold">صدور رأی داوری</span>
        <div className="flex gap-1.5">
          {c.status === "open" && (
            <button
              className="btn-ghost !py-1.5 text-[13px]"
              onClick={() =>
                onAct(
                  () => api.post(`/api/admin/arbitration/${c.id}/review`, { action: "start" }),
                  "پرونده به وضعیت «در حال بررسی» رفت",
                )
              }
            >
              شروع بررسی
            </button>
          )}
          <button
            className="btn-ghost !py-1.5 text-[13px] !text-danger"
            onClick={() => {
              if (confirm("این پرونده رد شود؟ سفارش از حالت شکایت خارج می‌شود.")) {
                onAct(
                  () => api.post(`/api/admin/arbitration/${c.id}/review`, { action: "reject" }),
                  "پرونده رد شد",
                );
              }
            }}
          >
            رد شکایت
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <Alert tone="warn">
          برای این سفارش فاکتوری صادر نشده است. می‌توانید شکایت را رد کنید.
        </Alert>
      ) : (
        <>
          <Alert tone="info">
            خروجی کار را در گفتگوی بالا ببینید و برای هر قلم فاکتور تعیین تکلیف
            کنید. اقلامی که «درست انجام شده» انتخاب شوند کامل به اپراتور می‌رسد؛
            برای هر قلم «مورد شکایت» درصد سهم اپراتور را مشخص کنید و باقی‌مانده
            به کیف پول مشتری برمی‌گردد.
          </Alert>

          <div className="space-y-2">
            {items.map((it) => {
              const v = verdicts[it.invoiceItemId] ?? "ok";
              const p = percents[it.invoiceItemId] ?? 100;
              return (
                <div
                  key={it.invoiceItemId}
                  className={`rounded-xl border p-3 ${
                    v === "disputed"
                      ? "border-warn/40 bg-warn/5"
                      : "border-line bg-panel"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold">
                        {it.title}
                        {it.quantity > 1 && (
                          <span className="mr-1 font-normal text-muted">
                            × {it.quantity.toLocaleString("fa-IR")}
                          </span>
                        )}
                      </div>
                      {it.note && (
                        <div className="text-[12px] leading-5 text-muted">{it.note}</div>
                      )}
                    </div>
                    <span className="shrink-0 text-xs font-bold text-warn">
                      {money(it.total)}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setVerdict(it.invoiceItemId, "ok")}
                      className={`btn-sm !py-1 text-[13px] ${v === "ok" ? "btn-primary" : "btn-ghost"}`}
                    >
                      <Icon name="check" size={13} /> درست انجام شده
                    </button>
                    <button
                      type="button"
                      onClick={() => setVerdict(it.invoiceItemId, "disputed")}
                      className={`btn-sm !py-1 text-[13px] ${v === "disputed" ? "btn-danger" : "btn-ghost"}`}
                    >
                      <Icon name="x" size={13} /> مورد شکایت
                    </button>
                  </div>

                  {v === "disputed" && (
                    <div className="mt-2 space-y-2 border-t border-line/60 pt-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] text-muted">سهم اپراتور</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          aria-label={`درصد سهم اپراتور از ${it.title}`}
                          value={p}
                          onChange={(e) => setPercent(it.invoiceItemId, Number(e.target.value))}
                          className="min-w-[120px] flex-1"
                        />
                        <span className="w-10 text-center text-xs font-bold" dir="ltr">
                          {p}%
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {[100, 75, 50, 25, 0].map((v2) => (
                          <button
                            key={v2}
                            type="button"
                            onClick={() => setPercent(it.invoiceItemId, v2)}
                            className={`btn-ghost !px-2 !py-0.5 text-[12px] ${p === v2 ? "border-accent text-accent" : ""}`}
                          >
                            {v2}%
                          </button>
                        ))}
                      </div>
                      <input
                        className="input !py-1.5 text-[13px]"
                        aria-label={`توضیح رأی برای ${it.title}`}
                        placeholder="توضیح کوتاه این قلم (اختیاری)"
                        value={notes[it.invoiceItemId] ?? ""}
                        onChange={(e) =>
                          setNotes((p2) => ({ ...p2, [it.invoiceItemId]: e.target.value }))
                        }
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <textarea
        aria-label="متن رأی"
        className="input min-h-[90px] text-[15px]"
        placeholder="توضیح و استدلال رأی… (این متن برای طرفین پرونده قابل مشاهده است)"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button
        className="btn-primary w-full"
        disabled={busy || items.length === 0}
        onClick={submit}
      >
        <Icon name="check" size={16} />
        {busy ? "در حال اجرا..." : "صدور رأی و تقسیم مبلغ"}
      </button>
    </div>
  );
}

/** کارت خلاصه یک طرف پرونده */
function PartyCard({
  title,
  name,
  phone,
  role,
  reason,
  defense,
  defenseBy,
  defenseAt,
  tone,
}: {
  title: string;
  name: string | null;
  phone?: string | null;
  role: string | null;
  reason?: string | null;
  defense?: string | null;
  defenseBy?: string | null;
  defenseAt?: string | null;
  tone: "danger" | "accent";
}) {
  return (
    <div
      className={`card p-4 ${tone === "danger" ? "border-danger/30 bg-danger/[0.03]" : "border-accent/30 bg-accent/[0.03]"}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span
          className={`text-[13px] font-bold ${tone === "danger" ? "text-danger" : "text-accent"}`}
        >
          {title}
        </span>
        <span className="badge bg-line/50 text-muted">
          {ROLE_FA[role ?? ""] ?? role ?? "—"}
        </span>
      </div>
      <div className="text-sm font-semibold">{name ?? "کاربر حذف‌شده"}</div>
      {phone && (
        <a
          href={`tel:${phone}`}
          dir="ltr"
          className="text-[13px] text-muted hover:text-accent"
        >
          {phone}
        </a>
      )}
      {reason && <p className="mt-2 text-[13px] leading-6">{reason}</p>}
      {defense ? (
        <div className="mt-3 rounded-lg border border-line bg-panel p-3">
          <div className="mb-1 text-[12px] font-bold text-muted">
            دفاعیه {defenseBy ?? ""} · {faDate(defenseAt)}
          </div>
          <p className="whitespace-pre-wrap text-[13px] leading-6">{defense}</p>
        </div>
      ) : (
        <p className="mt-3 text-[13px] text-muted">دفاعیه‌ای ثبت نشده است.</p>
      )}
    </div>
  );
}

/** پیام‌های گفتگوی سفارش شکایتی — مدرک داوری (فقط‌خواندنی) */
function ChatEvidence({
  complaintId,
  customerId,
  operatorId,
}: {
  complaintId: number;
  customerId: number | null;
  operatorId: number | null;
}) {
  const [msgs, setMsgs] = useState<ChatMsg[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    setMsgs(null);
    setErr("");
    api
      .get<ChatMsg[]>(`/api/admin/arbitration/${complaintId}/messages`)
      .then(setMsgs)
      .catch((e) => {
        setErr(e.message);
        setMsgs([]);
      });
  }, [complaintId]);

  return (
    <div className="card space-y-3 p-4">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-xs font-bold">
          <Icon name="chat" size={15} className="text-accent" />
          پیام‌های گفتگوی سفارش (مدرک داوری)
        </span>
        {msgs && (
          <span className="badge bg-line/60 text-muted">
            {msgs.length.toLocaleString("fa-IR")} پیام
          </span>
        )}
      </div>

      {err && <Alert>{err}</Alert>}
      {msgs === null && !err && (
        <p className="py-4 text-center text-[13px] text-muted">
          در حال بارگذاری گفتگو…
        </p>
      )}
      {msgs && msgs.length === 0 && (
        <p className="py-4 text-center text-[13px] text-muted">
          برای این سفارش پیامی ثبت نشده است.
        </p>
      )}
      {msgs && msgs.length > 0 && (
        <ul className="max-h-[420px] space-y-2 overflow-y-auto pl-1">
          {msgs.map((m) => {
            const fromCustomer = m.senderId === customerId;
            return (
              <li
                key={m.id}
                className={`flex flex-col ${fromCustomer ? "items-start" : "items-end"}`}
              >
                <div
                  className={`max-w-[85%] rounded-lg border px-3 py-2 ${
                    fromCustomer
                      ? "border-line bg-panel"
                      : "border-accent/30 bg-accent/5"
                  }`}
                >
                  <div className="mb-1 flex items-center gap-1.5 text-[12px] text-muted">
                    <span className="font-bold text-ink">
                      {m.senderName ?? "—"}
                    </span>
                    <span className="opacity-70">
                      {ROLE_FA[m.senderRole ?? ""] ?? m.senderRole}
                    </span>
                    <span className="opacity-60">{faDate(m.createdAt)}</span>
                  </div>
                  {m.body && (
                    <p className="whitespace-pre-wrap text-[14px] leading-6">
                      {m.body}
                    </p>
                  )}
                  {m.fileUrl && (
                    <a
                      href={fileUrl(m.fileUrl) ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 flex items-center gap-1 text-[13px] text-accent hover:underline"
                    >
                      <Icon name="doc" size={13} />
                      {m.fileName ?? "پیوست"}
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[12px] text-muted">
        این گفتگو فقط‌خواندنی است و هیچ پیامی حذف نمی‌شود؛ همان سندی است که
        داوری بر اساس آن انجام می‌شود.
      </p>
    </div>
  );
}
