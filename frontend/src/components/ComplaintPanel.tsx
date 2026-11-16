"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Empty, Spinner, StatusBadge } from "@/components/ui";
import Icon from "@/components/Icon";
import { faDate, money } from "@/lib/types";

export interface ComplaintRow {
  id: number;
  orderId: number;
  orderTitle: string | null;
  orderStatus: string | null;
  orderAmount: number;
  reason: string;
  status: string;
  statusFa: string;
  filedById: number;
  filedByName: string | null;
  againstUserId: number | null;
  againstName: string | null;
  customerName: string | null;
  operatorName: string | null;
  defenseText: string | null;
  defenseByName: string | null;
  defenseAt: string | null;
  defenseLocked: boolean;
  verdict: string | null;
  outcome: string | null;
  outcomeFa: string | null;
  /** نتیجه داوری قلم‌به‌قلم روی اقلام فاکتور */
  verdictItems?: {
    title: string;
    quantity: number;
    total: number;
    verdict: string;
    operatorPercent: number;
    operatorShare: number;
    customerShare: number;
    note: string;
  }[];
  createdAt: string | null;
  iAm: "filer" | "defendant" | "institute" | null;
  canDefend: boolean;
}

const ROLE_HINT: Record<string, string> = {
  filer: "شکایتی که ثبت کرده‌اید",
  defendant: "شکایتی علیه شما",
  institute: "شکایت مرتبط با اعضای موسسه شما",
};

const OUTCOME_TONE: Record<string, string> = {
  refund_customer: "bg-warn/10 text-warn",
  release_operator: "bg-success/10 text-success",
  split: "bg-accent/10 text-accent",
};

/**
 * پنل پیگیری شکایت — مشترک بین مشتری، اپراتور و مدیر موسسه.
 * هر کاربر فقط پرونده‌های مرتبط با خودش را از /api/complaints می‌بیند.
 */
export default function ComplaintPanel({
  chatBase = "/app",
}: {
  chatBase?: string;
}) {
  const [rows, setRows] = useState<ComplaintRow[] | null>(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(0);

  const load = () => {
    api
      .get<ComplaintRow[]>("/api/complaints")
      .then(setRows)
      .catch((e) => {
        setError(e.message);
        setRows([]);
      });
  };
  useEffect(load, []);

  // ثبت دفاعیه توسط طرف مقابل → پرونده از نظر دفاع بسته می‌شود و فرم باید حذف شود
  useEffect(() => {
    const onDefense = () => load();
    window.addEventListener("afagh:complaint:defense", onDefense);
    return () =>
      window.removeEventListener("afagh:complaint:defense", onDefense);
  }, []);

  const counts = useMemo(() => {
    const open =
      rows?.filter((r) => r.status === "open" || r.status === "under_review")
        .length ?? 0;
    return { open, total: rows?.length ?? 0 };
  }, [rows]);

  const submitDefense = async (id: number) => {
    const text = (draft[id] ?? "").trim();
    if (text.length < 10) {
      setError("متن دفاعیه را کامل بنویسید (حداقل ۱۰ کاراکتر)");
      return;
    }
    setSaving(id);
    setError("");
    try {
      await api.post(`/api/complaints/${id}/defense`, { text });
      setDraft((d) => ({ ...d, [id]: "" }));
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(0);
    }
  };

  return (
    <div className="complaint-page">
      <div className="complaint-page-heading flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title flex items-center gap-2 text-xl font-semibold">
          <Icon name="badge" size={22} className="text-accent" />
          شکایات
        </h1>
        {rows && (
          <div className="flex items-center gap-2">
            {counts.open > 0 && (
              <span className="badge bg-warn/10 text-warn">
                {counts.open.toLocaleString("fa-IR")} در جریان
              </span>
            )}
            <span className="badge bg-accent/10 text-accent">
              {counts.total.toLocaleString("fa-IR")} پرونده
            </span>
          </div>
        )}
      </div>

      <Alert tone="info">
        هر شکایت پس از ثبت به پشتیبانی ارجاع می‌شود. طرف مقابل فقط یک‌بار
        می‌تواند دفاعیه ثبت کند و پس از ثبت، امکان ویرایش یا ثبت دوباره بسته
        می‌شود. رأی نهایی به همه طرفین اطلاع داده می‌شود.
      </Alert>

      {error && <Alert tone="danger">{error}</Alert>}

      {rows === null ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty text="شکایتی برای شما ثبت نشده است" />
      ) : (
        <div className="space-y-3">
          {rows.map((c) => (
            <div key={c.id} className="complaint-case-card card space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  شکایت #{c.id}
                  <span className="text-xs font-normal text-muted">
                    سفارش #{c.orderId}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <StatusBadge status={c.status} />
                  {c.iAm && (
                    <span className="badge bg-line/60 text-muted">
                      {ROLE_HINT[c.iAm]}
                    </span>
                  )}
                </span>
              </div>

              <div className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                <div className="flex justify-between border-b border-line/50 py-1">
                  <span className="text-muted">شاکی</span>
                  <span className="font-bold">{c.filedByName || "—"}</span>
                </div>
                <div className="flex justify-between border-b border-line/50 py-1">
                  <span className="text-muted">طرف مقابل</span>
                  <span className="font-bold">{c.againstName || "—"}</span>
                </div>
                <div className="flex justify-between border-b border-line/50 py-1">
                  <span className="text-muted">موضوع سفارش</span>
                  <span>{c.orderTitle || "—"}</span>
                </div>
                <div className="flex justify-between border-b border-line/50 py-1">
                  <span className="text-muted">مبلغ</span>
                  <span>{money(c.orderAmount)}</span>
                </div>
                <div className="flex justify-between border-b border-line/50 py-1">
                  <span className="text-muted">تاریخ ثبت</span>
                  <span>{faDate(c.createdAt)}</span>
                </div>
                <div className="flex justify-between border-b border-line/50 py-1">
                  <span className="text-muted">وضعیت سفارش</span>
                  <span>
                    <StatusBadge status={c.orderStatus ?? ""} />
                  </span>
                </div>
              </div>

              <p className="whitespace-pre-wrap rounded-xl bg-panel2 p-3 text-sm leading-7">
                {c.reason}
              </p>

              {c.defenseText && (
                <div className="rounded-xl border border-brand/30 bg-accent/5 p-3">
                  <div className="mb-1 flex flex-wrap items-center gap-2 text-[13px] font-bold text-accent">
                    دفاعیه {c.defenseByName} · {faDate(c.defenseAt)}
                    <span className="badge bg-line/60 text-muted">
                      نهایی · قابل ویرایش نیست
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-7">
                    {c.defenseText}
                  </p>
                </div>
              )}

              {c.outcome && (
                <div className="rounded-xl border border-line p-3">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="text-[13px] font-bold">رأی داوری</span>
                    <span
                      className={`badge ${OUTCOME_TONE[c.outcome] ?? "bg-line text-muted"}`}
                    >
                      {c.outcomeFa}
                    </span>
                  </div>
                  {c.verdict && (
                    <p className="whitespace-pre-wrap text-sm leading-7 text-muted">
                      {c.verdict}
                    </p>
                  )}

                  {/* تقسیم مبلغ روی هر قلمِ مورد شکایت */}
                  {(c.verdictItems ?? []).length > 0 && (
                    <div className="mt-2 divide-y divide-line/60 rounded-lg bg-panel2/50 p-2">
                      {(c.verdictItems ?? []).map((v, i) => (
                        <div
                          key={i}
                          className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[13px]"
                        >
                          <span className="font-bold">
                            {v.title}
                            {v.quantity > 1 && (
                              <span className="mr-1 font-normal text-muted">
                                × {v.quantity.toLocaleString("fa-IR")}
                              </span>
                            )}
                          </span>
                          <span className="text-muted">
                            {v.verdict === "disputed" ? (
                              <>
                                سهم اپراتور {money(v.operatorShare)} · برگشت به
                                مشتری {money(v.customerShare)}
                              </>
                            ) : (
                              <span className="text-success">درست انجام شده</span>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {c.canDefend && !c.defenseText && !c.outcome && (
                <div className="space-y-2 rounded-xl border border-line p-3">
                  <div className="text-[13px] font-bold">
                    ثبت دفاعیه (فقط یک‌بار)
                  </div>
                  <textarea
                    aria-label="پاسخ به شکایت"
                    className="input min-h-[90px]"
                    placeholder="توضیح دهید کار چگونه انجام شده و چرا شکایت را وارد نمی‌دانید..."
                    value={draft[c.id] ?? ""}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, [c.id]: e.target.value }))
                    }
                  />
                  <button
                    className="btn-primary !py-2 text-sm"
                    disabled={saving === c.id}
                    onClick={() => submitDefense(c.id)}
                  >
                    <Icon name="check" size={16} />
                    ارسال دفاعیه
                  </button>
                </div>
              )}

              <Link
                href={`${chatBase}/orders/${c.orderId}`}
                className="btn-ghost w-full !py-2 text-sm"
              >
                <Icon name="chat" size={16} />
                مشاهده گفتگوی سفارش #{c.orderId}
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
