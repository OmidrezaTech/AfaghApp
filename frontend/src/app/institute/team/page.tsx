"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { normalizeDigits } from "@/lib/useOtpResendCooldown";
import {
  Alert,
  Empty,
  ErrorState,
  Spinner,
  Stars,
  StatusBadge,
  FilterTabs,
} from "@/components/ui";
import Icon from "@/components/Icon";
import OperatorStats from "@/components/OperatorStats";
import TrendChart from "@/components/TrendChart";
import Dialog from "@/components/Dialog";
import { faDate, money, type Order } from "@/lib/types";

/* ---------- انواع ---------- */

interface Member {
  id: number;
  fullName: string;
  phone: string;
  role: string;
  isOnline: boolean;
  avgRating: number;
  ratingCount: number;
}

interface PendingInvite {
  id: number;
  code: string;
  phone: string;
  createdAt: string | null;
  payType: string;
  commissionPercent: number | null;
  fixedSalary: number | null;
  workingHours: string;
  durationMonths?: number | null;
  trialDays?: number | null;
  monthlyLeaveDays?: number | null;
}

interface ReportsData {
  employees: {
    operatorId: number;
    name: string;
    orders: number;
    completed: number;
    earned: number;
    leaveDays?: number;
  }[];
  services: {
    name: string;
    count: number;
    completed: number;
    earned: number;
  }[];
  finance: {
    invoiced: number;
    commission: number;
    operatorEarned: number;
    completed: number;
    cancelled: number;
    disputed: number;
  };
  series?: { bucket: string; bucketEnd?: string; count: number; earned: number }[];
}

type TabKey = "reports" | "worklog" | "members" | "invite" | "calendar";

const RANGE_FA: Record<string, string> = {
  day: "روز",
  week: "هفته",
  month: "ماه",
  quarter: "سه ماه",
  halfyear: "شش ماه",
  year: "یک سال",
};

const ATT_FA: Record<string, string> = {
  present: "حاضر",
  leave: "مرخصی",
  off: "تعطیل",
};

/** برچسب ماه شمسی از کلید میلادی YYYY-MM */
function jalaliMonthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    month: "long",
    timeZone: "UTC",
  }).format(d);
}

function reportDateLabel(key: string, options: Intl.DateTimeFormatOptions): string {
  const [datePart, hourPart] = key.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const hour = hourPart ? Number(hourPart) : 12;
  const date = new Date(Date.UTC(year, month - 1, day, hour));
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    ...options,
    timeZone: "UTC",
  }).format(date);
}

/* ---------- تب گزارش‌ها ---------- */

function ReportsTab() {
  const [range, setRange] = useState("month");
  const [result, setResult] = useState<{range: string; data: ReportsData} | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const data = result?.range === range ? result.data : null;

  useEffect(() => {
    let active = true;
    setResult(null);
    setError("");
    api
      .get<ReportsData>(`/api/users/institute/reports?range=${range}`)
      .then((data) => { if (active) setResult({ range, data }); })
      .catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [range, retry]);

  const maxService = data
    ? Math.max(1, ...data.services.map((s) => s.count))
    : 1;

  return (
    <div className="space-y-5">
      {/* انتخاب بازه */}
      <div className="flex flex-wrap gap-2">
        {Object.entries(RANGE_FA).map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={range === k}
            onClick={() => { if (range !== k) { setError(""); setRange(k); } }}
            className={`chip ${
              range === k
                ? "chip-active"
                : "border-line text-muted hover:border-brand/40"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => setRetry((n) => n + 1)} />
      ) : !data ? (
        <Spinner />
      ) : (
        <div className="space-y-5">
          {/* دید کلی: میله (تعداد) + خط (درآمد) */}
          {data.series && data.series.length > 0 && (
            <TrendChart
              points={data.series.map((s, index) => ({
                label: range === "day"
                  ? reportDateLabel(s.bucket, { hour: "2-digit" })
                  : range === "week"
                    ? reportDateLabel(s.bucket, { weekday: "long", day: "numeric", month: "short" })
                    : range === "month"
                      ? `هفته ${(index + 1).toLocaleString("fa-IR")} · ${reportDateLabel(s.bucket, { day: "numeric", month: "short" })} تا ${reportDateLabel(s.bucketEnd ?? s.bucket, { day: "numeric", month: "short" })}`
                      : jalaliMonthLabel(s.bucket),
                axisLabel: range === "day"
                  ? (index % 3 === 0 || index === data.series!.length - 1
                    ? reportDateLabel(s.bucket, { hour: "2-digit" })
                    : "")
                  : range === "week"
                    ? reportDateLabel(s.bucket, { weekday: "short" })
                    : range === "month"
                      ? `هفته ${(index + 1).toLocaleString("fa-IR")}`
                      : jalaliMonthLabel(s.bucket),
                count: s.count,
                earned: s.earned,
              }))}
              moneyLabel="تومان"
              title={range === "day" ? "روند امروز — ساعتی" : range === "week" ? "روند هفته — روزانه" : range === "month" ? "روند ماه — هفتگی" : "روند تعداد کار و درآمد تکمیل‌شده"}
            />
          )}

          {/* مالی */}
          <section>
            <h3 className="mb-3 flex items-center gap-2 text-xs font-bold text-muted">
              <Icon name="card" size={14} className="text-accent" />
              گزارش مالی
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <MiniStat
                label="مجموع فاکتورها"
                value={money(data.finance.invoiced)}
                tone="text-accent"
              />
              <MiniStat
                label="درآمد اپراتورها"
                value={money(data.finance.operatorEarned)}
                tone="text-success"
              />
              <MiniStat
                label="کمیسیون پلتفرم"
                value={money(data.finance.commission)}
                tone="text-warn"
              />
              <MiniStat
                label="کار تکمیل‌شده"
                value={data.finance.completed.toLocaleString("fa-IR")}
                tone="text-success"
              />
              <MiniStat
                label="لغو / داوری"
                value={`${data.finance.cancelled.toLocaleString("fa-IR")} / ${data.finance.disputed.toLocaleString("fa-IR")}`}
                tone={
                  data.finance.cancelled + data.finance.disputed > 0
                    ? "text-danger"
                    : "text-muted"
                }
              />
            </div>
          </section>

          {/* کارمندان */}
          <section>
            <h3 className="mb-3 flex items-center gap-2 text-xs font-bold text-muted">
              <Icon name="users" size={14} className="text-accent" />
              گزارش کارمندان
            </h3>
            {data.employees.length === 0 ||
            data.employees.every(
              (e) => e.orders === 0 && (e.leaveDays ?? 0) === 0,
            ) ? (
              <Empty text="در این بازه فعالیتی ثبت نشده" />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="data-table min-w-[560px]">
                  <thead>
                    <tr className="bg-panel2/60 text-[13px] text-muted">
                      <th className="p-3 text-right first:rounded-tr-xl">
                        کارمند
                      </th>
                      <th className="p-3 text-right">کل کارها</th>
                      <th className="p-3 text-right">تکمیل‌شده</th>
                      <th className="p-3 text-right">درآمد</th>
                      <th className="p-3 text-right last:rounded-tl-xl">
                        روز مرخصی
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.employees.map((e) => (
                      <tr
                        key={e.operatorId}
                        className="border-t border-line/40 hover:bg-panel2/40"
                      >
                        <td className="p-3 font-bold">{e.name}</td>
                        <td className="p-3">
                          {e.orders.toLocaleString("fa-IR")}
                        </td>
                        <td className="p-3 text-success">
                          {e.completed.toLocaleString("fa-IR")}
                        </td>
                        <td className="p-3 font-bold text-success">
                          {e.earned ? money(e.earned) : "—"}
                        </td>
                        <td
                          className={`p-3 ${(e.leaveDays ?? 0) > 0 ? "text-warn" : "text-muted"}`}
                        >
                          {(e.leaveDays ?? 0).toLocaleString("fa-IR")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* خدمت‌ها */}
          <section>
            <h3 className="mb-3 flex items-center gap-2 text-xs font-bold text-muted">
              <Icon name="tag" size={14} className="text-accent" />
              گزارش خدمت‌ها (دسته‌بندی)
            </h3>
            {data.services.length === 0 ? (
              <Empty text="در این بازه سفارشی ثبت نشده" />
            ) : (
              <div className="space-y-3">
                {data.services.map((s, i) => (
                  <div key={s.name}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-bold">{s.name}</span>
                      <span className="text-muted">
                        <b className="text-ink">
                          {s.count.toLocaleString("fa-IR")}
                        </b>{" "}
                        کار
                        {s.completed > 0 && (
                          <span className="text-success">
                            {" "}
                            · {s.completed.toLocaleString("fa-IR")} تکمیل
                          </span>
                        )}
                        {s.earned > 0 && (
                          <span className="text-success">
                            {" "}
                            · {money(s.earned)}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-line/40">
                      <div
                        className={`h-full rounded-full ${i === 0 ? "bg-brand" : "bg-accent/50"}`}
                        style={{
                          width: `${Math.max(5, (s.count / maxService) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function MiniStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: string;
}) {
  return (
    <div className="rounded-xl border border-line p-3 text-center">
      <div className={`text-sm font-semibold ${tone}`}>{value}</div>
      <div className="mt-0.5 text-[13px] text-muted">{label}</div>
    </div>
  );
}

/* ---------- تب کارکرد جزئی ---------- */

function WorkLogTab() {
  const [rows, setRows] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    setRows(null);
    api
      .get<Order[]>("/api/users/institute/worklog")
      .then((data) => { if (active) setRows(data); })
      .catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [retry]);

  if (error) return <ErrorState message={error} onRetry={() => setRetry((n) => n + 1)} />;
  if (rows === null) return <Spinner />;

  const perOperator = new Map<
    number,
    { name: string; count: number; earned: number }
  >();
  for (const o of rows) {
    if (o.operatorId == null) continue;
    const cur = perOperator.get(o.operatorId) ?? {
      name: o.operatorName ?? `#${o.operatorId}`,
      count: 0,
      earned: 0,
    };
    cur.count += 1;
    if (o.status === "completed") cur.earned += o.operatorAmount || 0;
    perOperator.set(o.operatorId, cur);
  }

  return (
    <div className="space-y-4">
      {perOperator.size > 0 && (
        <div className="flex flex-wrap gap-2">
          {Array.from(perOperator.entries()).map(([id, s]) => (
            <span
              key={id}
              className="flex items-center gap-2 rounded-full border border-line bg-panel2 px-3 py-1.5 text-xs"
            >
              <span className="h-2 w-2 rounded-full bg-brand" />
              <b>{s.name}</b>
              <span className="text-muted">
                {s.count.toLocaleString("fa-IR")} کار
              </span>
              {s.earned > 0 && (
                <span className="font-bold text-success">
                  {money(s.earned)}
                </span>
              )}
            </span>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <Empty text="هنوز کاری برای موسسه ثبت نشده" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="data-table min-w-[720px]">
            <thead>
              <tr className="bg-panel2/60 text-[13px] text-muted">
                <th className="p-3 text-right first:rounded-tr-xl">سفارش</th>
                <th className="p-3 text-right">اپراتور</th>
                <th className="p-3 text-right">سهم اپراتور</th>
                <th className="p-3 text-right">وضعیت</th>
                <th className="p-3 text-right">شروع کار</th>
                <th className="p-3 text-right last:rounded-tl-xl">
                  آخرین تغییر
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr
                  key={o.id}
                  className="border-t border-line/40 transition-colors hover:bg-panel2/40"
                >
                  <td className="p-3">
                    <div className="font-bold">
                      {o.title || o.categoryName}{" "}
                      <span className="text-xs text-muted">#{o.id}</span>
                    </div>
                    <div className="text-[13px] text-muted">
                      {o.categoryName ?? "سفارشی"}
                    </div>
                  </td>
                  <td className="p-3">
                    <span className="flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 rounded-full ${o.operatorOnline ? "bg-success" : "bg-muted/40"}`}
                      />
                      {o.operatorName ?? "—"}
                    </span>
                  </td>
                  <td className="p-3">
                    {o.operatorAmount ? (
                      <b className="text-success">{money(o.operatorAmount)}</b>
                    ) : (
                      <span className="text-xs text-muted">—</span>
                    )}
                  </td>
                  <td className="p-3">
                    <StatusBadge status={o.status} />
                  </td>
                  <td className="p-3 text-xs text-muted">
                    {faDate(o.createdAt)}
                  </td>
                  <td className="p-3 text-xs text-muted">
                    {faDate(o.updatedAt ?? o.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ---------- تب اعضای تیم ---------- */

interface ContractData {
  payType: string;
  commissionPercent: number | null;
  fixedSalary: number | null;
  benefits: string;
  workingHours: string;
  legalTerms: string;
  durationMonths: number | null;
  trialDays: number | null;
  monthlyLeaveDays: number | null;
  status: string;
  createdAt: string | null;
}

/** کارت خوانای شرایط قرارداد */
function ContractCard({ c }: { c: ContractData }) {
  const rows: { label: string; value: string }[] = [
    {
      label: "نوع پرداخت",
      value:
        c.payType === "commission"
          ? `کارمزد ${c.commissionPercent}٪ از هر کار`
          : `حقوق ثابت ${c.fixedSalary ? money(c.fixedSalary) + " تومان/ماه" : "—"}`,
    },
    { label: "ساعت کاری", value: c.workingHours || "—" },
    {
      label: "مدت قرارداد",
      value: c.durationMonths
        ? `${c.durationMonths.toLocaleString("fa-IR")} ماه`
        : "نامعین",
    },
    {
      label: "دوره آزمایشی",
      value:
        c.trialDays != null
          ? `${c.trialDays.toLocaleString("fa-IR")} روز`
          : "—",
    },
    {
      label: "مرخصی ماهانه",
      value:
        c.monthlyLeaveDays != null
          ? `${c.monthlyLeaveDays.toLocaleString("fa-IR")} روز`
          : "طبق قانون کار",
    },
    { label: "مزایا", value: c.benefits || "—" },
  ];
  const statusFa: Record<string, string> = {
    active: "فعال",
    pending: "در انتظار",
    rejected: "ردشده",
    terminated: "فسخ‌شده",
  };
  return (
    <div className="rounded-xl border border-brand/25 bg-accent/5 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-xs font-semibold text-accent">
          <Icon name="badge" size={14} />
          شرایط قرارداد {statusFa[c.status] ? `(${statusFa[c.status]})` : ""}
        </h4>
        <span className="text-[12px] text-muted">{faDate(c.createdAt)}</span>
      </div>
      <div className="grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
        {rows.map((r) => (
          <div
            key={r.label}
            className="flex justify-between gap-2 border-b border-line/40 py-1"
          >
            <span className="shrink-0 text-muted">{r.label}</span>
            <span className="text-left font-bold">{r.value}</span>
          </div>
        ))}
      </div>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-muted hover:text-ink">
          مواد قانونی قرارداد
        </summary>
        <p className="mt-2 whitespace-pre-wrap rounded-xl bg-panel2 p-3 leading-6 text-muted">
          {c.legalTerms}
        </p>
      </details>
    </div>
  );
}

function MembersTab({
  team,
  onReload,
}: {
  team: Member[];
  onReload: () => void;
}) {
  const [openId, setOpenId] = useState<number | null>(null);
  const [contracts, setContracts] = useState<
    Record<number, ContractData | null>
  >({});
  const [error, setError] = useState("");

  const toggle = async (id: number) => {
    if (openId === id) {
      setOpenId(null);
      return;
    }
    setOpenId(id);
    if (!(id in contracts)) {
      try {
        const c = await api.get<ContractData | null>(
          `/api/users/team/${id}/contract`,
        );
        setContracts((prev) => ({ ...prev, [id]: c }));
      } catch {
        setContracts((prev) => ({ ...prev, [id]: null }));
      }
    }
  };

  const remove = async (id: number) => {
    setError("");
    try {
      await api.del(`/api/users/team/${id}`);
      onReload();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-3">
      {error && <Alert>{error}</Alert>}
      {team.length === 0 ? (
        <Empty text="هنوز عضوی ندارید — از تب «دعوت و قرارداد» اپراتور دعوت کنید" />
      ) : (
        team.map((m) => (
          <div key={m.id} className="rounded-xl border border-line">
            <div className="flex items-center justify-between gap-3 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                    m.role === "institute_manager"
                      ? "bg-accent/10 text-accent"
                      : "bg-panel2 text-muted"
                  }`}
                >
                  {(m.fullName || "؟").trim().charAt(0)}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold">
                    {m.fullName}{" "}
                    {m.role === "institute_manager" && (
                      <span className="badge bg-accent/10 text-accent">
                        مدیر
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <span dir="ltr">{m.phone}</span>
                    <span
                      className={`inline-block h-2 w-2 rounded-full ${m.isOnline ? "bg-success" : "bg-muted/40"}`}
                      title={m.isOnline ? "آنلاین" : "آفلاین"}
                    />
                    <span>{m.isOnline ? "آنلاین" : "آفلاین"}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  className="cursor-pointer rounded-lg border border-line px-3 py-1.5 text-xs font-bold text-muted transition-colors hover:border-brand hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  onClick={() => toggle(m.id)}
                >
                  {openId === m.id ? "بستن جزئیات" : "جزئیات و عملکرد"}
                </button>
                {m.role !== "institute_manager" && (
                  <button
                    className="cursor-pointer rounded-lg border border-danger/30 px-2 py-1.5 text-xs text-danger transition-colors hover:bg-danger/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-danger"
                    onClick={() => remove(m.id)}
                  >
                    فسخ قرارداد
                  </button>
                )}
              </div>
            </div>
            {openId === m.id && (
              <div className="space-y-4 border-t border-line/50 bg-panel2/40 p-4">
                {contracts[m.id] === undefined ? (
                  <Spinner />
                ) : contracts[m.id] ? (
                  <ContractCard c={contracts[m.id]!} />
                ) : (
                  <p className="rounded-xl bg-panel2 p-3 text-xs text-muted">
                    قراردادی برای این عضو ثبت نشده است.
                  </p>
                )}
                <div>
                  <h4 className="mb-2 text-xs font-bold text-muted">
                    عملکرد و مهارت‌ها
                  </h4>
                  <OperatorStats endpoint={`/api/users/team/${m.id}/stats`} teamMemberLayout />
                </div>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

/* ---------- تب دعوت و قرارداد ---------- */

function InviteTab({ onReload }: { onReload: () => void }) {
  const [phone, setPhone] = useState("");
  const [payType, setPayType] = useState<"commission" | "salary">("commission");
  const [commissionPercent, setCommissionPercent] = useState("70");
  const [fixedSalary, setFixedSalary] = useState("");
  const [benefits, setBenefits] = useState("");
  const [workingHours, setWorkingHours] = useState("");
  const [legalTerms, setLegalTerms] = useState("");
  const [durationMonths, setDurationMonths] = useState("12");
  const [trialDays, setTrialDays] = useState("30");
  const [monthlyLeaveDays, setMonthlyLeaveDays] = useState("");
  const [pending, setPending] = useState<PendingInvite[] | null>(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [sending, setSending] = useState(false);
  const sendingLock = useRef(false);
  const [showPreview, setShowPreview] = useState(false);

  const loadPending = useCallback(() => {
    api
      .get<PendingInvite[]>("/api/users/team/pending-invites")
      .then(setPending)
      .catch(() => setPending([]));
  }, []);
  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const send = async () => {
    if (sendingLock.current) return;
    setError("");
    setOk("");
    if (!/^\d{11}$/.test(phone.trim()))
      return setError("شماره موبایل ۱۱ رقمی را وارد کنید");
    sendingLock.current = true;
    setSending(true);
    try {
      const r = await api.post<{ message: string }>("/api/users/team/invite", {
        phone: phone.trim(),
        payType,
        commissionPercent:
          payType === "commission"
            ? parseInt(commissionPercent, 10) || 0
            : null,
        fixedSalary:
          payType === "salary"
            ? parseInt(fixedSalary.replace(/\D/g, ""), 10) || 0
            : null,
        benefits,
        workingHours,
        legalTerms,
        durationMonths: durationMonths ? parseInt(durationMonths, 10) : null,
        trialDays: trialDays ? parseInt(trialDays, 10) : null,
        monthlyLeaveDays: monthlyLeaveDays
          ? parseInt(monthlyLeaveDays, 10)
          : null,
      });
      setOk(r.message);
      setPhone("");
      loadPending();
      onReload();
    } catch (e: any) {
      setError(e.message);
    } finally {
      sendingLock.current = false;
      setSending(false);
    }
  };

  const cancelInvite = async (id: number) => {
    setError("");
    try {
      await api.del(`/api/users/team/pending-invites/${id}`);
      loadPending();
    } catch (e: any) {
      setError(e.message);
    }
  };

  // پیش‌نمایش زنده قرارداد
  const preview: ContractData = {
    payType,
    commissionPercent: parseInt(commissionPercent, 10) || 0,
    fixedSalary: parseInt(fixedSalary.replace(/\D/g, ""), 10) || null,
    benefits: benefits || "—",
    workingHours: workingHours || "—",
    legalTerms: legalTerms || "متن پیش‌فرض قانون کار جمهوری اسلامی ایران",
    durationMonths: durationMonths ? parseInt(durationMonths, 10) : null,
    trialDays: trialDays ? parseInt(trialDays, 10) : null,
    monthlyLeaveDays: monthlyLeaveDays ? parseInt(monthlyLeaveDays, 10) : null,
    status: "pending",
    createdAt: new Date().toISOString(),
  };

  return (
    <div className="space-y-5">
      {/* فرم دعوت + قرارداد */}
      <div className="space-y-4 rounded-xl border border-line p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <Icon name="plus" size={15} className="text-accent" />
          دعوت اپراتور و تنظیم قرارداد
        </h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field">
              <span className="label">شماره موبایل اپراتور *</span>
              <input
                className="input"
                dir="ltr"
                inputMode="numeric"
                placeholder="09xxxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(normalizeDigits(e.target.value).replace(/\D/g, ""))}
              />
            </label>
            <p className="mt-1 text-[13px] text-muted">
              اگر ثبت‌نام نکرده باشد، کد دعوت صادر می‌شود.
            </p>
          </div>
          <div>
            <label className="field">
              <span className="label">ساعت کاری موسسه *</span>
              <input
                className="input"
                placeholder="مثلاً: شنبه تا چهارشنبه ۹ تا ۱۸"
                value={workingHours}
                onChange={(e) => setWorkingHours(e.target.value)}
              />
            </label>
          </div>
        </div>

        <div>
          <label className="label">نوع پرداخت *</label>
          <div className="flex gap-2">
            <button
              onClick={() => setPayType("commission")}
              className={`flex-1 cursor-pointer rounded-xl border px-4 py-2.5 text-xs font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                payType === "commission"
                  ? "border-brand bg-accent/10 text-accent"
                  : "border-line text-muted"
              }`}
            >
              درصدی از هر کار (کارمزد)
            </button>
            <button
              onClick={() => setPayType("salary")}
              className={`flex-1 cursor-pointer rounded-xl border px-4 py-2.5 text-xs font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                payType === "salary"
                  ? "border-brand bg-accent/10 text-accent"
                  : "border-line text-muted"
              }`}
            >
              حقوق ثابت ماهانه
            </button>
          </div>
        </div>

        {payType === "commission" ? (
          <div className="sm:w-1/2">
            <label className="label">درصد کارمزد اپراتور از هر کار *</label>
            <div className="flex items-center gap-3">
              <input
                aria-label="درصد کارمزد"
                type="range"
                min={0}
                max={100}
                value={commissionPercent}
                onChange={(e) => setCommissionPercent(e.target.value)}
                className="h-2 flex-1 cursor-pointer"
              />
              <span className="w-14 rounded-lg bg-accent/10 py-1 text-center text-sm font-semibold text-accent">
                {commissionPercent}٪
              </span>
            </div>
          </div>
        ) : (
          <div className="sm:w-1/2">
            <label className="field">
              <span className="label">حقوق ثابت ماهانه (تومان) *</span>
              <input
                className="input"
                dir="ltr"
                inputMode="numeric"
                placeholder="12000000"
                value={fixedSalary}
                onChange={(e) =>
                  setFixedSalary(normalizeDigits(e.target.value).replace(/\D/g, ""))
                }
              />
            </label>
            {fixedSalary && (
              <p className="mt-1 text-[13px] text-muted">
                {money(parseInt(fixedSalary, 10) || 0)}
              </p>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="field">
              <span className="label">مدت قرارداد (ماه)</span>
              <input
                className="input"
                dir="ltr"
                inputMode="numeric"
                value={durationMonths}
                onChange={(e) =>
                  setDurationMonths(normalizeDigits(e.target.value).replace(/\D/g, ""))
                }
              />
            </label>
          </div>
          <div>
            <label className="field">
              <span className="label">دوره آزمایشی (روز)</span>
              <input
                className="input"
                dir="ltr"
                inputMode="numeric"
                value={trialDays}
                onChange={(e) =>
                  setTrialDays(normalizeDigits(e.target.value).replace(/\D/g, ""))
                }
              />
            </label>
            <p className="mt-1 text-[12px] text-muted">
              حداکثر ۹۰ روز طبق قانون کار
            </p>
          </div>
          <div>
            <label className="field">
              <span className="label">مرخصی ماهانه (روز)</span>
              <input
                className="input"
                dir="ltr"
                inputMode="numeric"
                placeholder="طبق قانون"
                value={monthlyLeaveDays}
                onChange={(e) =>
                  setMonthlyLeaveDays(normalizeDigits(e.target.value).replace(/\D/g, ""))
                }
              />
            </label>
          </div>
        </div>

        <div>
          <label className="field">
            <span className="label">مزایا (بیمه، ایاب‌وذهاب، پاداش و...)</span>
            <textarea
              className="input min-h-[70px]"
              placeholder="مثلاً: بیمه تامین اجتماعی، پاداش عملکرد فصلی، ایاب و ذهاب"
              value={benefits}
              onChange={(e) => setBenefits(e.target.value)}
            />
          </label>
        </div>

        <div>
          <label className="field">
            <span className="label">مواد قانونی قرارداد (طبق قانون کار)</span>
            <textarea
              className="input min-h-[90px] text-xs leading-6"
              value={legalTerms}
              onChange={(e) => setLegalTerms(e.target.value)}
              placeholder="خالی بگذارید تا متن پیش‌فرض قانون کار جمهوری اسلامی ایران درج شود"
            />
          </label>
        </div>

        {error && <Alert>{error}</Alert>}
        {ok && <Alert tone="success">{ok}</Alert>}

        {/* پیش‌نمایش زنده قرارداد */}
        <button
          className="cursor-pointer text-xs font-bold text-accent hover:underline focus:outline-none"
          onClick={() => setShowPreview(!showPreview)}
        >
          {showPreview
            ? "بستن پیش‌نمایش قرارداد ▲"
            : "پیش‌نمایش قرارداد قبل از ارسال ▼"}
        </button>
        {showPreview && (
          <div className="rounded-xl border border-dashed border-brand/40 p-4">
            <p className="mb-3 text-center text-[13px] text-muted">
              پیش‌نمایش قراردادی که اپراتور می‌بیند
            </p>
            <ContractCard c={preview} />
          </div>
        )}

        <button
          className="btn-primary w-full"
          disabled={sending || phone.length < 11}
          onClick={send}
        >
          <Icon name="send" size={16} />
          {sending ? "در حال ارسال..." : "ارسال درخواست همکاری"}
        </button>
      </div>

      {/* دعوت‌نامه‌های در انتظار پاسخ */}
      <div>
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
          <Icon name="clock" size={15} className="text-warn" />
          در انتظار پاسخ اپراتور
        </h3>
        {pending === null ? (
          <Spinner />
        ) : pending.length === 0 ? (
          <Empty text="دعوت‌نامه در انتظاری ندارید" />
        ) : (
          <div className="space-y-2">
            {pending.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warn/30 bg-warn/5 p-3 text-xs"
              >
                <div>
                  <span className="font-bold" dir="ltr">
                    {p.phone}
                  </span>
                  <span className="mr-2 text-muted">
                    {p.payType === "commission"
                      ? `کارمزد ${p.commissionPercent ?? "—"}٪`
                      : `حقوق ثابت ${p.fixedSalary ? money(p.fixedSalary) : "—"}`}
                  </span>
                  {p.workingHours && (
                    <span className="mr-2 text-muted">· {p.workingHours}</span>
                  )}
                  {p.durationMonths && (
                    <span className="mr-2 text-muted">
                      · {p.durationMonths.toLocaleString("fa-IR")} ماه
                    </span>
                  )}
                  <span className="mr-2 text-muted">
                    · {faDate(p.createdAt)}
                  </span>
                </div>
                <button
                  className="cursor-pointer rounded-lg border border-danger/30 px-2 py-1 text-xs text-danger transition-colors hover:bg-danger/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-danger"
                  onClick={() => cancelInvite(p.id)}
                >
                  لغو دعوت
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- تب تقویم مدیریتی ---------- */

const WEEK_DAYS = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
];

interface DayCell {
  operatorId: number;
  day: string;
  status: string;
  leaveFrom?: string | null;
  leaveTo?: string | null;
}

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** پاپ‌آپ انتخاب وضعیت یک روز */
function DayPopup({
  memberName,
  day,
  current,
  onClose,
  onSave,
}: {
  memberName: string;
  day: string;
  current: DayCell | undefined;
  onClose: () => void;
  onSave: (status: string, leaveFrom?: string, leaveTo?: string) => void;
}) {
  const [mode, setMode] = useState<string>(current?.status ?? "present");
  const [from, setFrom] = useState(current?.leaveFrom ?? "09");
  const [to, setTo] = useState(current?.leaveTo ?? "12");

  const OPTIONS = [
    {
      key: "present",
      label: "حاضر در موسسه",
      icon: "check",
      cls: "border-success/40 bg-success/10 text-success",
    },
    {
      key: "leave",
      label: "مرخصی تمام‌روز",
      icon: "clock",
      cls: "border-warn/40 bg-warn/10 text-warn",
    },
    {
      key: "leave_hourly",
      label: "مرخصی ساعتی",
      icon: "clock",
      cls: "border-warn/40 bg-warn/5 text-warn",
    },
    {
      key: "off",
      label: "تعطیل موسسه",
      icon: "x",
      cls: "border-line bg-panel2 text-muted",
    },
  ];
  const isHourly = mode === "leave_hourly";

  return (
    <Dialog open onClose={onClose} title="ثبت وضعیت حضور" className="max-w-sm">
      <div className="dialog-body space-y-4">
        <div>
          <h3 className="text-sm font-semibold">{memberName}</h3>
          <p className="text-xs text-muted">{faDate(day + "T00:00:00Z")}</p>
        </div>

        <div className="grid gap-2">
          {OPTIONS.map((o) => {
            const selected =
              mode === o.key || (o.key === "leave" && mode === "leave");
            return (
              <button
                key={o.key}
                onClick={() => setMode(o.key)}
                className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  selected
                    ? o.cls + " ring-2 ring-brand/40"
                    : "border-line text-muted"
                }`}
              >
                <Icon name={o.icon} size={15} />
                {o.label}
              </button>
            );
          })}
        </div>

        {isHourly && (
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-warn/30 bg-warn/5 p-3">
            <div>
              <label className="field">
                <span className="label">از ساعت</span>
                <input
                  className="input text-center"
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={2}
                  value={from}
                  onChange={(e) =>
                    setFrom(normalizeDigits(e.target.value).replace(/\D/g, "").slice(0, 2))
                  }
                />
              </label>
            </div>
            <div>
              <label className="field">
                <span className="label">تا ساعت</span>
                <input
                  className="input text-center"
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={2}
                  value={to}
                  onChange={(e) =>
                    setTo(normalizeDigits(e.target.value).replace(/\D/g, "").slice(0, 2))
                  }
                />
              </label>
            </div>
            <p className="col-span-2 text-[13px] text-muted">
              مرخصی ساعتی: اپراتور فقط در این بازه غایب است و بقیه روز در موسسه
              کار می‌کند.
            </p>
          </div>
        )}

        <div className="flex gap-2">
          <button
            className="btn-primary flex-1"
            onClick={() => {
              if (isHourly)
                onSave("leave", from.padStart(2, "0"), to.padStart(2, "0"));
              else if (mode === "leave") onSave("leave");
              else onSave(mode);
            }}
          >
            <Icon name="check" size={15} />
            ثبت
          </button>
          <button className="btn-ghost" onClick={onClose}>
            انصراف
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function CalendarTab({ team }: { team: Member[] }) {
  const [weekStart, setWeekStart] = useState<Date>(() => {
    const today = new Date();
    const offset = (today.getDay() + 1) % 7; // شنبه = شروع هفته ایران
    const s = new Date(today);
    s.setDate(today.getDate() - offset);
    s.setHours(0, 0, 0, 0);
    return s;
  });
  const [cells, setCells] = useState<Map<string, DayCell>>(new Map());
  const [popup, setPopup] = useState<{ member: Member; day: string } | null>(
    null,
  );
  const [error, setError] = useState("");
  const [loadedWeek, setLoadedWeek] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const requestId = useRef(0);

  const days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      return d;
    });
  }, [weekStart]);

  const weekKey = isoDay(days[0]);
  const load = useCallback(async () => {
    const ticket = ++requestId.current;
    setLoadError("");
    setLoadedWeek("");
    try {
      const rows = await api.get<DayCell[]>(
        `/api/users/institute/attendance?date_from=${isoDay(days[0])}&date_to=${isoDay(days[6])}`,
      );
      if (ticket !== requestId.current) return;
      const m = new Map<string, DayCell>();
      for (const r of rows) m.set(`${r.operatorId}:${r.day}`, r);
      setCells(m);
      setLoadedWeek(weekKey);
    } catch (e: any) {
      if (ticket === requestId.current) setLoadError(e.message);
    }
  }, [days, weekKey]);

  useEffect(() => {
    load();
    return () => { requestId.current++; };
  }, [load]);

  const save = async (
    member: Member,
    day: string,
    status: string,
    leaveFrom?: string,
    leaveTo?: string,
  ) => {
    if (saveLock.current || loadedWeek !== weekKey) return;
    saveLock.current = true;
    setSaving(true);
    setError("");
    setPopup(null);
    try {
      await api.post("/api/users/institute/attendance", {
        operatorId: member.id,
        day,
        status,
        leaveFrom: leaveFrom ?? null,
        leaveTo: leaveTo ?? null,
      });
      // Show the saved state only after the server confirms it.
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  const todayIso = isoDay(new Date());
  const shiftWeek = (n: number) => {
    if (saveLock.current) return;
    setPopup(null);
    setError("");
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + n * 7);
    setWeekStart(d);
  };

  const cellLabel = (st: DayCell | undefined): string => {
    if (!st || st.status === "present") return "حاضر";
    if (st.status === "off") return "تعطیل";
    if (st.leaveFrom && st.leaveTo) return `${st.leaveFrom}-${st.leaveTo}`;
    return "مرخصی";
  };
  const cellCls = (st: DayCell | undefined): string => {
    if (!st || st.status === "present")
      return "border-success/40 bg-success/10 text-success";
    if (st.status === "off") return "border-line bg-panel2 text-muted";
    return "border-warn/40 bg-warn/10 text-warn";
  };

  if (team.length === 0)
    return <Empty text="ابتدا از تب «دعوت و قرارداد» اپراتور اضافه کنید" />;

  return (
    <div className="space-y-3">
      {error && <Alert>{error}</Alert>}

      {/* ناوبری هفته */}
      <div className="flex items-center justify-between">
        <button
          className="btn-ghost cursor-pointer !py-1.5 text-xs"
          disabled={saving}
          onClick={() => shiftWeek(-1)}
        >
          ← هفته قبل
        </button>
        <span className="text-xs font-bold text-muted">
          {faDate(days[0].toISOString())} تا {faDate(days[6].toISOString())}
        </span>
        <button
          className="btn-ghost cursor-pointer !py-1.5 text-xs"
          disabled={saving}
          onClick={() => shiftWeek(1)}
        >
          هفته بعد →
        </button>
      </div>

      {/* راهنما */}
      <div className="flex flex-wrap gap-3 text-[13px] text-muted">
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded bg-success" /> حاضر
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded bg-warn" /> مرخصی (تمام‌روز یا
          ساعتی)
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded bg-muted/40" /> تعطیل موسسه
        </span>
        <span>— با کلیک روی هر خانه، منوی انتخاب باز می‌شود</span>
      </div>

      {/* جدول هفتگی */}
      {loadError ? <ErrorState message={loadError} onRetry={() => void load()} /> :
        loadedWeek !== weekKey ? <Spinner /> :
      <div className="table-scroll rounded-xl border border-line" role="region" aria-label="تقویم هفتگی حضور" tabIndex={0}>
        <table className="data-table min-w-[680px] text-xs">
          <caption className="sr-only">وضعیت حضور اپراتورها در هفته انتخاب‌شده</caption>
          <thead>
            <tr className="bg-panel2/60 text-[13px] text-muted">
              <th className="p-2.5 text-right first:rounded-tr-xl">اپراتور</th>
              {days.map((d, i) => (
                <th
                  key={i}
                  className={`p-2.5 text-center ${isoDay(d) === todayIso ? "text-accent" : ""}`}
                >
                  {WEEK_DAYS[i]}
                  <div className="text-[11px] opacity-70">
                    {faDate(d.toISOString()).split("،")[0]}
                  </div>
                </th>
              ))}
              <th className="p-2.5 text-center last:rounded-tl-xl" />
            </tr>
          </thead>
          <tbody>
            {team.map((m) => (
              <tr key={m.id} className="border-t border-line/40">
                <td className="p-2.5 font-bold">
                  <span className="flex items-center gap-1.5">
                    <span
                      className={`h-2 w-2 rounded-full ${m.isOnline ? "bg-success" : "bg-muted/40"}`}
                    />
                    {m.fullName}
                  </span>
                </td>
                {days.map((d) => {
                  const key = `${m.id}:${isoDay(d)}`;
                  const st = cells.get(key);
                  return (
                    <td key={key} className="p-1.5 text-center">
                      <button
                        className={`w-full cursor-pointer rounded-lg border px-1 py-1.5 font-bold transition-all hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${cellCls(st)}`}
                        type="button"
                        disabled={saving}
                        onClick={() => setPopup({ member: m, day: isoDay(d) })}
                        aria-label={`${m.fullName} — ${WEEK_DAYS[days.indexOf(d)]} — ${cellLabel(st)}`}
                        title={`${m.fullName} — ${WEEK_DAYS[days.indexOf(d)]} — ${cellLabel(st)}`}
                      >
                        {cellLabel(st)}
                      </button>
                    </td>
                  );
                })}
                <td className="p-2.5" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>}

      <p className="rounded-xl bg-panel2 p-3 text-[13px] leading-5 text-muted">
        «مرخصی» یعنی اپراتور آن روز در موسسه نیست و آزاد است کار شخصی بگیرد؛ با
        «مرخصی ساعتی» فقط در بازه انتخابی غایب است.
      </p>

      {/* پاپ‌آپ انتخاب وضعیت */}
      {popup && (
        <DayPopup
          memberName={popup.member.fullName}
          day={popup.day}
          current={cells.get(`${popup.member.id}:${popup.day}`)}
          onClose={() => setPopup(null)}
          onSave={(status, leaveFrom, leaveTo) =>
            save(popup.member, popup.day, status, leaveFrom, leaveTo)
          }
        />
      )}
    </div>
  );
}

/* ---------- صفحه اصلی ---------- */

export default function InstituteManagePage() {
  const [team, setTeam] = useState<Member[] | null>(null);
  const [tab, setTab] = useState<TabKey>("reports");
  const [teamError, setTeamError] = useState("");
  const teamRequest = useRef(0);

  const load = useCallback(() => {
    const ticket = ++teamRequest.current;
    setTeamError("");
    return api
      .get<Member[]>("/api/users/team")
      .then((data) => { if (ticket === teamRequest.current) setTeam(data); })
      .catch((e) => { if (ticket === teamRequest.current) setTeamError(e.message); });
  }, []);
  useEffect(() => {
    load();
    return () => { teamRequest.current++; };
  }, [load]);

  if (teamError) return <ErrorState message={teamError} onRetry={load} />;
  if (!team) return <Spinner />;

  const TABS: { key: TabKey; label: string; icon: string }[] = [
    { key: "reports", label: "گزارش‌ها", icon: "dashboard" },
    { key: "worklog", label: "کارکرد جزئی", icon: "clock" },
    {
      key: "members",
      label: `اعضا (${team.length.toLocaleString("fa-IR")})`,
      icon: "users",
    },
    { key: "invite", label: "دعوت و قرارداد", icon: "plus" },
    { key: "calendar", label: "تقویم", icon: "chat" },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="page-title ">مدیریت موسسه من</h1>
        <p className="text-xs text-muted">
          گزارش‌ها، قرارداد اپراتورها و تقویم حضور
        </p>
      </div>

      <FilterTabs
        value={tab}
        onChange={setTab}
        label="مدیریت مؤسسه"
        items={TABS.map((item) => ({
          value: item.key,
          label: (
            <>
              <Icon name={item.icon} size={15} />
              {item.label}
            </>
          ),
        }))}
      />

      <div className="space-y-5">
        {tab === "reports" && <ReportsTab />}
        {tab === "worklog" && <WorkLogTab />}
        {tab === "members" && <MembersTab team={team} onReload={load} />}
        {tab === "invite" && <InviteTab onReload={load} />}
        {tab === "calendar" && <CalendarTab team={team} />}
      </div>
    </div>
  );
}
