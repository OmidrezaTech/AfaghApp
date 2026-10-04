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
  support: "پشتیبان",
  admin: "مالک",
};

const OUTCOMES: { key: string; label: string; hint: string }[] = [
  {
    key: "refund_customer",
    label: "برگشت مبلغ به مشتری",
    hint: "سفارش لغو و مبلغ به کیف پول مشتری برمی‌گردد",
  },
  {
    key: "release_operator",
    label: "پرداخت به اپراتور",
    hint: "سفارش تکمیل و مبلغ به اپراتور/موسسه واریز می‌شود",
  },
  {
    key: "split",
    label: "تقسیم مبلغ بین طرفین",
    hint: "نصف‌نیم؛ سفارش تکمیل می‌شود",
  },
];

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
    <div className="space-y-5">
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
            <Icon name="clip" size={16} />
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
  const [outcome, setOutcome] = useState("release_operator");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const closed = c.status === "resolved" || c.status === "rejected";

  const submit = async () => {
    if (text.trim().length < 10) {
      alert("توضیح رأی را کامل بنویسید (حداقل ۱۰ کاراکتر)");
      return;
    }
    setBusy(true);
    await onAct(
      () =>
        api.post(`/api/support/complaints/${c.id}/verdict`, {
          outcome,
          verdict: text.trim(),
        }),
      "رأی صادر و اجرا شد",
    );
    setText("");
    setBusy(false);
  };

  return (
    <div className="card overflow-hidden p-0">
      {/* سربرگ پرونده */}
      <button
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
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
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

          {/* اطلاعات سفارش */}
          <div className="card p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold">اطلاعات سفارش</span>
              <Link
                href={`/admin/orders?q=${c.orderId}`}
                className="text-[11px] text-accent hover:underline"
              >
                مشاهده سفارش
              </Link>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px] sm:grid-cols-4">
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
              <span className="text-xs font-bold text-success">
                رأی صادر شده
                {c.outcome
                  ? `: ${OUTCOMES.find((o) => o.key === c.outcome)?.label ?? c.outcome}`
                  : ""}
              </span>
              {c.verdict && <p className="text-xs leading-6">{c.verdict}</p>}
              <span className="text-[11px] text-muted">
                {c.decidedByName ?? "—"} · {faDate(c.decidedAt)}
              </span>
            </div>
          ) : (
            <div className="card space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold">صدور رأی داوری</span>
                <div className="flex gap-1.5">
                  {c.status === "open" && (
                    <button
                      className="btn-ghost !py-1.5 text-[11px]"
                      onClick={() =>
                        onAct(
                          () =>
                            api.post(`/api/admin/arbitration/${c.id}/review`, {
                              action: "start",
                            }),
                          "پرونده به وضعیت «در حال بررسی» رفت",
                        )
                      }
                    >
                      شروع بررسی
                    </button>
                  )}
                  <button
                    className="btn-ghost !py-1.5 text-[11px] !text-danger"
                    onClick={() => {
                      if (confirm("این پرونده رد شود؟")) {
                        onAct(
                          () =>
                            api.post(`/api/admin/arbitration/${c.id}/review`, {
                              action: "reject",
                            }),
                          "پرونده رد شد",
                        );
                      }
                    }}
                  >
                    رد شکایت
                  </button>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-3">
                {OUTCOMES.map((o) => (
                  <button
                    key={o.key}
                    onClick={() => setOutcome(o.key)}
                    className={`rounded-lg border p-3 text-right transition-colors ${
                      outcome === o.key
                        ? "border-accent bg-accent/10"
                        : "border-line hover:bg-ink/[0.02]"
                    }`}
                  >
                    <div className="text-xs font-bold">{o.label}</div>
                    <div className="mt-1 text-[10px] leading-5 text-muted">
                      {o.hint}
                    </div>
                  </button>
                ))}
              </div>

              <textarea
                aria-label="متن رأی"
                className="input min-h-[90px] text-[13px]"
                placeholder="توضیح و استدلال رأی… (این متن برای طرفین پرونده قابل مشاهده است)"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button
                className="btn-primary w-full"
                disabled={busy}
                onClick={submit}
              >
                <Icon name="check" size={16} />
                صدور و اجرای رأی
              </button>
            </div>
          )}
        </div>
      )}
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
          className={`text-[11px] font-bold ${tone === "danger" ? "text-danger" : "text-accent"}`}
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
          className="text-[11px] text-muted hover:text-accent"
        >
          {phone}
        </a>
      )}
      {reason && <p className="mt-2 text-[11px] leading-6">{reason}</p>}
      {defense ? (
        <div className="mt-3 rounded-lg border border-line bg-panel p-3">
          <div className="mb-1 text-[10px] font-bold text-muted">
            دفاعیه {defenseBy ?? ""} · {faDate(defenseAt)}
          </div>
          <p className="whitespace-pre-wrap text-[11px] leading-6">{defense}</p>
        </div>
      ) : (
        <p className="mt-3 text-[11px] text-muted">دفاعیه‌ای ثبت نشده است.</p>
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
        <p className="py-4 text-center text-[11px] text-muted">
          در حال بارگذاری گفتگو…
        </p>
      )}
      {msgs && msgs.length === 0 && (
        <p className="py-4 text-center text-[11px] text-muted">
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
                  <div className="mb-1 flex items-center gap-1.5 text-[10px] text-muted">
                    <span className="font-bold text-ink">
                      {m.senderName ?? "—"}
                    </span>
                    <span className="opacity-70">
                      {ROLE_FA[m.senderRole ?? ""] ?? m.senderRole}
                    </span>
                    <span className="opacity-60">{faDate(m.createdAt)}</span>
                  </div>
                  {m.body && (
                    <p className="whitespace-pre-wrap text-[12px] leading-6">
                      {m.body}
                    </p>
                  )}
                  {m.fileUrl && (
                    <a
                      href={fileUrl(m.fileUrl) ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 flex items-center gap-1 text-[11px] text-accent hover:underline"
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
      <p className="text-[10px] text-muted">
        این گفتگو فقط‌خواندنی است و هیچ پیامی حذف نمی‌شود؛ همان سندی است که
        داوری بر اساس آن انجام می‌شود.
      </p>
    </div>
  );
}
