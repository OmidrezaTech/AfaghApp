"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import { Alert, Empty, Spinner } from "@/components/ui";
import { faDate, money } from "@/lib/types";

interface Complaint {
  id: number;
  orderId: number;
  filedBy: number;
  againstUserId: number | null;
  reason: string;
  status: string;
  orderStatus: string | null;
  orderAmount: number;
  defenseText: string | null;
  defenseByName: string | null;
  defenseAt: string | null;
  createdAt: string | null;
}

const OUTCOME_FA: Record<string, string> = {
  refund_customer: "برگشت پول به مشتری",
  release_operator: "آزادسازی پول به اپراتور",
  split: "تقسیم پول (نصف‌نیم)",
};

export default function ComplaintsPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Complaint[] | null>(null);
  const [verdict, setVerdict] = useState<
    Record<number, { outcome: string; verdict: string }>
  >({});
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const isAdmin = user?.role === "admin";

  const load = () => {
    api
      .get<Complaint[]>("/api/support/complaints")
      .then(setRows)
      .catch((e) => {
        setError(e.message);
        setRows([]);
      });
  };
  useEffect(() => {
    load();
  }, []);

  const submit = async (id: number, outcome: string) => {
    setError("");
    setOk("");
    try {
      const v = verdict[id]?.verdict ?? "";
      const r = await api.post<{ executed: boolean }>(
        `/api/support/complaints/${id}/verdict`,
        {
          outcome,
          verdict: v,
        },
      );
      setOk(
        r.executed
          ? "رأی صادر و بلافاصله اجرا شد"
          : "رأی ثبت شد و برای اجرا به ادمین ارجاع شد",
      );
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (!rows) return <Spinner />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title ">شکایات و داوری</h1>
        {isAdmin && (
          <span className="badge bg-accent/10 text-accent">
            اجرای مستقیم رأی
          </span>
        )}
      </div>

      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      {rows.length === 0 ? (
        <Empty text="شکایتی وجود ندارد" />
      ) : (
        <div className="space-y-3">
          {rows.map((c) => {
            const isOpen = c.status !== "resolved";
            const v = verdict[c.id] ?? {
              outcome: "release_operator",
              verdict: "",
            };
            return (
              <div key={c.id} className="card space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">
                    شکایت #{c.id} — سفارش #{c.orderId}
                  </span>
                  <span
                    className={`badge ${isOpen ? "bg-danger/10 text-danger" : "bg-success/10 text-success"}`}
                  >
                    {isOpen ? "باز" : "حل‌شده"}
                  </span>
                </div>
                <p className="text-sm leading-6">{c.reason}</p>
                <div className="text-xs text-muted">
                  ثبت‌کننده: کاربر #{c.filedBy} · مبلغ سفارش:{" "}
                  {money(c.orderAmount)} · {faDate(c.createdAt)}
                </div>

                {/* دفاعیه طرف مقابل — برای داوری لازم است */}
                {c.defenseText && (
                  <div className="rounded-xl border border-accent/30 bg-accent/5 p-3">
                    <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] font-bold text-accent">
                      دفاعیه {c.defenseByName} · {faDate(c.defenseAt)}
                      <span className="badge bg-line/60 text-muted">
                        نهایی · یک‌بار ثبت شده
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-7">
                      {c.defenseText}
                    </p>
                  </div>
                )}

                {isOpen && (
                  <div className="space-y-2 border-t border-line pt-3">
                    <div className="grid gap-2 sm:grid-cols-3">
                      {Object.entries(OUTCOME_FA).map(([k, l]) => (
                        <button
                          key={k}
                          onClick={() =>
                            setVerdict({
                              ...verdict,
                              [c.id]: { ...v, outcome: k },
                            })
                          }
                          className={`rounded-xl border px-3 py-2 text-xs ${
                            v.outcome === k
                              ? "border-brand bg-accent/10 text-accent"
                              : "border-line text-muted"
                          }`}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                    <textarea
                      aria-label="متن رأی"
                      className="input min-h-[70px]"
                      placeholder="توضیح رأی داوری..."
                      value={v.verdict}
                      onChange={(e) =>
                        setVerdict({
                          ...verdict,
                          [c.id]: { ...v, verdict: e.target.value },
                        })
                      }
                    />
                    <button
                      className="btn-primary w-full"
                      onClick={() => submit(c.id, v.outcome)}
                    >
                      صدور رأی
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
