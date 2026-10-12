"use client";

import { useEffect, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { Alert, Empty, Spinner, FilterTabs, PageHeader } from "@/components/ui";
import Icon, { type IconName } from "@/components/Icon";
import { faDate, money } from "@/lib/types";

interface Charge {
  id: number;
  userId: number;
  userName: string | null;
  userPhone: string | null;
  amount: number;
  /** مبلغی که کاربر اعلام کرده — اگر ادمین اصلاح کرده با amount فرق دارد */
  declaredAmount: number;
  amountEdited: boolean;
  receiptUrl: string;
  createdAt: string | null;
}
interface Settlement {
  id: number;
  userId: number;
  userName: string | null;
  amount: number;
  sheba: string;
  status: string;
  createdAt: string | null;
}

type Tab = "charges" | "settlements";

const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: "charges", label: "شارژ کیف پول", icon: "wallet" },
  { key: "settlements", label: "تسویه‌ها", icon: "card" },
];

export default function AdminPayments() {
  const [tab, setTab] = useState<Tab>("charges");
  const [charges, setCharges] = useState<Charge[] | null>(null);
  const [settlements, setSettlements] = useState<Settlement[] | null>(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  // ویرایش مبلغ شارژ: مقدار پیشنهادی هر ردیف (۰ = ویرایش‌نشده)
  const [amountDraft, setAmountDraft] = useState<Record<number, number>>({});
  const [savingId, setSavingId] = useState(0);

  const load = () => {
    api
      .get<Charge[]>("/api/wallet/charges/pending")
      .then(setCharges)
      .catch((e) => {
        setError(e.message);
        setCharges([]);
      });
    api
      .get<Settlement[]>("/api/wallet/settlements/pending")
      .then(setSettlements)
      .catch((e) => {
        setError(e.message);
        setSettlements([]);
      });
  };
  useEffect(() => {
    load();
    // real-time: رخداد staff لیست‌ها را بدون لود رفرش می‌کند
    const refresh = () => load();
    window.addEventListener("afagh:staff:refresh", refresh);
    return () => window.removeEventListener("afagh:staff:refresh", refresh);
  }, []);

  const flash = (msg: string) => {
    setOk(msg);
    setTimeout(() => setOk(""), 3000);
  };

  const reviewSettlement = async (id: number, approve: boolean) => {
    setError("");
    setOk("");
    try {
      await api.post(`/api/wallet/settlements/${id}/review`, {
        approve,
        note: "",
      });
      flash(approve ? "تسویه انجام شد" : "درخواست رد شد");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const reviewCharge = async (id: number, approve: boolean) => {
    setError("");
    setOk("");
    // اگر مبلغ اصلاح‌نشده باقی مانده، همان لحظه در درخواست تایید اعمال می‌شود
    const draft = amountDraft[id];
    const hasDraft =
      draft != null &&
      draft > 0 &&
      draft !== charges?.find((c) => c.id === id)?.amount;
    try {
      await api.post(`/api/wallet/charges/${id}/review`, {
        approve,
        note: "",
        ...(hasDraft ? { amount: draft } : {}),
      });
      setAmountDraft((d) => {
        const next = { ...d };
        delete next[id];
        return next;
      });
      flash(
        approve
          ? "شارژ تایید و به کیف پول کاربر اضافه شد"
          : "درخواست شارژ رد شد",
      );
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  /** ذخیره مبلغ اصلاح‌شده بدون تایید (مبلغ اعلامی کاربر حفظ می‌شود) */
  const saveChargeAmount = async (id: number) => {
    const amount = amountDraft[id];
    if (!amount || amount <= 0) {
      setError("مبلغ واردشده نامعتبر است");
      return;
    }
    setSavingId(id);
    setError("");
    setOk("");
    try {
      await api.patch(`/api/wallet/charges/${id}/amount`, { amount });
      setAmountDraft((d) => {
        const next = { ...d };
        delete next[id];
        return next;
      });
      flash("مبلغ اصلاح شد — حالا «تایید و شارژ» را بزنید");
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingId(0);
    }
  };

  const counts: Record<Tab, number | null> = {
    charges: charges?.length ?? null,
    settlements: settlements?.length ?? null,
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="مدیریت مالی"
        description="درخواست‌های شارژ کیف پول و تسویه‌های در انتظار بررسی."
        actions={
          <a href="/admin/deposit-cards" className="btn-ghost">
            <Icon name="card" size={15} />
            کارت‌های واریز
          </a>
        }
      />

      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      <FilterTabs
        value={tab}
        onChange={setTab}
        label="بخش مالی"
        items={TABS.map((item) => ({
          value: item.key,
          label: (
            <>
              <Icon name={item.icon} size={15} />
              {item.label}
              {!!counts[item.key] && (
                <span className="badge bg-panel2 text-muted">
                  {counts[item.key]?.toLocaleString("fa-IR")}
                </span>
              )}
            </>
          ),
        }))}
      />

      {/* ===== تب شارژ کیف پول ===== */}
      {tab === "charges" &&
        (charges === null ? (
          <Spinner />
        ) : charges.length === 0 ? (
          <Empty text="درخواست شارژی در انتظار نیست" />
        ) : (
          <div className="space-y-3">
            <Alert tone="info">
              اگر مبلغ اعلامی کاربر با مبلغ واقعی واریزی فرق دارد، مبلغ درست را
              بنویسید و «ذخیره مبلغ» را بزنید؛ سپس «تایید و شارژ» همان مبلغ را به
              کیف پول کاربر اضافه می‌کند. مبلغ اعلامی کاربر برای سابقه حفظ می‌شود.
            </Alert>
            {charges.map((c) => {
              const draft = amountDraft[c.id];
              const dirty = draft != null && draft > 0 && draft !== c.amount;
              return (
                <div
                  key={c.id}
                  className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
                >
                  <a
                    href={fileUrl(c.receiptUrl) ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={fileUrl(c.receiptUrl) ?? ""}
                      alt="رسید شارژ"
                      className="h-24 w-32 rounded-xl border border-line object-cover"
                    />
                  </a>
                  <div className="flex-1 text-sm">
                    <div className="text-muted">
                      {c.userName ?? `کاربر #${c.userId}`} ·{" "}
                      <span dir="ltr">{c.userPhone}</span>
                    </div>
                    <div className="text-[11px] text-muted">
                      {faDate(c.createdAt)}
                    </div>

                    {/* مبلغ اعلامی کاربر */}
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="text-xs text-muted">
                        مبلغ اعلامی کاربر:
                      </span>
                      <span
                        className={`font-bold ${
                          dirty || c.amountEdited ? "text-warn" : "text-ink"
                        }`}
                      >
                        {money(dirty ? draft : c.declaredAmount)}
                      </span>
                      {c.amountEdited && !dirty && (
                        <span className="badge bg-warn/10 text-warn">
                          اصلاح‌شده به {money(c.amount)}
                        </span>
                      )}
                    </div>

                    {/* ویرایش مبلغ */}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        step={1000}
                        aria-label={`مبلغ درست شارژ برای ${c.userName ?? c.userId}`}
                        className="input w-40 !py-1.5 text-sm"
                        placeholder={String(c.amount)}
                        value={draft ?? ""}
                        onChange={(e) =>
                          setAmountDraft((d) => ({
                            ...d,
                            [c.id]: Number(e.target.value.replace(/[^\d]/g, "")),
                          }))
                        }
                      />
                      {dirty && (
                        <>
                          <button
                            className="btn-ghost !px-3 !py-1.5 text-xs"
                            disabled={savingId === c.id}
                            onClick={() => saveChargeAmount(c.id)}
                          >
                            {savingId === c.id ? "در حال ذخیره..." : "ذخیره مبلغ"}
                          </button>
                          <button
                            className="btn-quiet !px-3 !py-1.5 text-xs"
                            onClick={() =>
                              setAmountDraft((d) => {
                                const next = { ...d };
                                delete next[c.id];
                                return next;
                              })
                            }
                          >
                            انصراف
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button
                      className="btn-success"
                      onClick={() => reviewCharge(c.id, true)}
                    >
                      <Icon name="check" size={15} /> تایید و شارژ
                    </button>
                    <button
                      className="btn-danger"
                      onClick={() => reviewCharge(c.id, false)}
                    >
                      <Icon name="x" size={15} /> رد
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ))}

      {/* ===== تب تسویه‌ها ===== */}
      {tab === "settlements" &&
        (settlements === null ? (
          <Spinner />
        ) : settlements.length === 0 ? (
          <Empty text="درخواست تسویه‌ای نیست" />
        ) : (
          <div className="space-y-3">
            {settlements.map((s) => (
              <div
                key={s.id}
                className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
              >
                <div className="flex-1 text-sm">
                  <div className="font-bold text-success">
                    {money(s.amount)}
                  </div>
                  <div className="text-xs text-muted" dir="ltr">
                    {s.sheba}
                  </div>
                  <div className="text-[11px] text-muted">
                    {s.userName ?? `کاربر #${s.userId}`} · {faDate(s.createdAt)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    className="btn-success"
                    onClick={() => reviewSettlement(s.id, true)}
                  >
                    <Icon name="check" size={15} /> واریز شد
                  </button>
                  <button
                    className="btn-danger"
                    onClick={() => reviewSettlement(s.id, false)}
                  >
                    <Icon name="x" size={15} /> رد
                  </button>
                </div>
              </div>
            ))}
          </div>
        ))}
    </div>
  );
}