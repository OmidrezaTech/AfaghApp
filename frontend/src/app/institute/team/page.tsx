"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Empty, Spinner, Stars, StatusBadge } from "@/components/ui";
import Icon from "@/components/Icon";
import OperatorStats from "@/components/OperatorStats";
import { faDate, money, type Order } from "@/lib/types";

interface Member {
  id: number;
  fullName: string;
  phone: string;
  role: string;
  isOnline: boolean;
  avgRating: number;
  ratingCount: number;
}

type TabKey = string; // "institute" | "worklog" | "member:<id>"

/** جمع‌بندی کوچک هر اپراتور در بالای جدول کارکرد */
function OperatorChip({ name, count, earned }: { name: string; count: number; earned: number }) {
  return (
    <span className="flex items-center gap-2 rounded-full border border-line bg-panel2 px-3 py-1.5 text-xs">
      <span className="h-2 w-2 rounded-full bg-brand" />
      <b>{name}</b>
      <span className="text-muted">{count.toLocaleString("fa-IR")} کار</span>
      {earned > 0 && <span className="font-bold text-success">{money(earned)}</span>}
    </span>
  );
}

/** جدول دقیق کارکرد: هر کار را چه اپراتوری، چه قدر و چه زمانی انجام داده */
function WorkLog() {
  const [rows, setRows] = useState<Order[] | null>(null);

  useEffect(() => {
    api.get<Order[]>("/api/users/institute/worklog").then(setRows).catch(() => setRows([]));
  }, []);

  if (rows === null) return <Spinner />;

  const perOperator = new Map<number, { name: string; count: number; earned: number }>();
  for (const o of rows) {
    if (o.operatorId == null) continue;
    const cur = perOperator.get(o.operatorId) ?? { name: o.operatorName ?? `#${o.operatorId}`, count: 0, earned: 0 };
    cur.count += 1;
    if (o.status === "completed") cur.earned += o.operatorAmount || 0;
    perOperator.set(o.operatorId, cur);
  }

  return (
    <div className="space-y-4">
      {/* جمع‌بندی هر اپراتور */}
      {perOperator.size > 0 && (
        <div className="flex flex-wrap gap-2">
          {Array.from(perOperator.entries()).map(([id, s]) => (
            <OperatorChip key={id} name={s.name} count={s.count} earned={s.earned} />
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <Empty text="هنوز کاری برای موسسه ثبت نشده" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-line bg-panel2/60 text-[11px] text-muted">
                <th className="rounded-tr-xl p-3 text-right">سفارش</th>
                <th className="p-3 text-right">اپراتور</th>
                <th className="p-3 text-right">سهم اپراتور</th>
                <th className="p-3 text-right">وضعیت</th>
                <th className="p-3 text-right">شروع کار</th>
                <th className="rounded-tl-xl p-3 text-right">آخرین تغییر</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className="border-b border-line/40 transition-colors last:border-0 hover:bg-white/[0.03]">
                  <td className="p-3">
                    <div className="font-bold">
                      {o.title || o.categoryName} <span className="text-xs text-muted">#{o.id}</span>
                    </div>
                    <div className="text-[11px] text-muted">{o.categoryName ?? "سفارشی"}</div>
                  </td>
                  <td className="p-3">
                    <span className="flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${o.operatorOnline ? "bg-success" : "bg-muted/40"}`} />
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
                  <td className="p-3"><StatusBadge status={o.status} /></td>
                  <td className="p-3 text-xs text-muted">{faDate(o.createdAt)}</td>
                  <td className="p-3 text-xs text-muted">{faDate(o.updatedAt ?? o.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function TeamPage() {
  const [team, setTeam] = useState<Member[] | null>(null);
  const [tab, setTab] = useState<TabKey>("institute");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  const load = () => api.get<Member[]>("/api/users/team").then(setTeam).catch(() => setTeam([]));
  useEffect(() => {
    load();
  }, []);

  const invite = async () => {
    setError("");
    setOk("");
    try {
      await api.post("/api/users/team/invite", { phone, fullName });
      setOk("عضو به تیم اضافه شد");
      setPhone("");
      setFullName("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const remove = async (id: number) => {
    setError("");
    try {
      await api.del(`/api/users/team/${id}`);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const tabs = useMemo(() => {
    const t: { key: TabKey; label: string; icon: string }[] = [
      { key: "institute", label: "کل موسسه", icon: "dashboard" },
      { key: "worklog", label: "کارکرد جزئی", icon: "clock" },
    ];
    for (const m of team ?? []) {
      t.push({
        key: `member:${m.id}`,
        label: m.role === "institute_manager" ? `${m.fullName} (مدیر)` : m.fullName,
        icon: "user",
      });
    }
    return t;
  }, [team]);

  if (!team) return <Spinner />;

  const activeMemberId = tab.startsWith("member:") ? Number(tab.split(":")[1]) : null;
  const activeMember = activeMemberId ? team.find((m) => m.id === activeMemberId) : null;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-black">تیم من</h1>

      {/* تب‌ها: کل موسسه / کارکرد جزئی / هر عضو */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-bold transition-all ${
              tab === t.key
                ? "border-brand bg-gradient-to-l from-brand to-brand/70 text-white shadow-sm shadow-brand/30"
                : "border-line text-muted hover:border-brand/40 hover:text-ink"
            }`}
          >
            <Icon name={t.icon} size={14} />
            {t.label}
          </button>
        ))}
      </div>

      {/* محتوای تب */}
      <div className="card p-5">
        {tab === "institute" && <OperatorStats endpoint="/api/users/institute/stats" />}
        {tab === "worklog" && <WorkLog />}
        {activeMember && <OperatorStats endpoint={`/api/users/team/${activeMember.id}/stats`} />}
      </div>

      <div className="card space-y-3 p-5">
        <h2 className="text-sm font-bold">دعوت اپراتور جدید</h2>
        <input className="input" dir="ltr" placeholder="09xxxxxxxxx" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <input className="input" placeholder="نام و نام خانوادگی" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <button className="btn-primary w-full" disabled={phone.length < 10} onClick={invite}>
          <Icon name="plus" size={16} />
          افزودن به تیم
        </button>
      </div>

      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      {team.length === 0 ? (
        <Empty text="هنوز عضوی ندارید" />
      ) : (
        <div className="card divide-y divide-line">
          {team.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-3 p-4">
              <div>
                <div className="text-sm font-bold">
                  {m.fullName} {m.role === "institute_manager" && <span className="badge bg-brand/10 text-brand">مدیر</span>}
                </div>
                <div className="text-xs text-muted" dir="ltr">{m.phone}</div>
              </div>
              <div className="flex items-center gap-3">
                <Stars value={m.avgRating} size="text-xs" />
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full ${m.isOnline ? "bg-success" : "bg-muted/40"}`}
                  title={m.isOnline ? "آنلاین" : "آفلاین"}
                />
                {m.role !== "institute_manager" && (
                  <button className="text-xs text-danger" onClick={() => remove(m.id)}>
                    حذف
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
