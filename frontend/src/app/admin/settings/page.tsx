"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";

interface Row {
  key: string;
  value: string;
  label: string;
}

export default function AdminSettings() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    api
      .get<Record<string, { value: string; label: string }>>("/api/settings")
      .then((data) => {
        const list = Object.entries(data).map(([key, v]) => ({ key, ...v }));
        setRows(list);
        setDrafts(Object.fromEntries(list.map((r) => [r.key, r.value])));
      })
      .catch((e) => setError(e.message));
  }, []);

  const save = async (key: string) => {
    setError("");
    setOk("");
    try {
      await api.post("/api/settings", { key, value: drafts[key] });
      setOk("ذخیره شد ✓");
      setTimeout(() => setOk(""), 2000);
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (!rows) return error ? <Alert>{error}</Alert> : <Spinner />;

  const commissionKeys = [
    "operator_commission_percent",
    "institute_commission_percent",
  ];
  const commissions = rows.filter((r) => commissionKeys.includes(r.key));
  const others = rows.filter(
    (r) => !commissionKeys.includes(r.key) && r.key !== "commission_percent",
  );

  return (
    <div className="space-y-4">
      <h1 className="page-title flex items-center gap-2">
        <Icon name="gear" size={22} />
        تنظیمات کلان سیستم
      </h1>
      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      {/* کمیسیون‌ها */}
      <div className="card !p-0">
        <h2 className="border-b border-line p-4 text-sm font-bold">
          درصد کمیسیون پلتفرم
        </h2>
        <div className="divide-y divide-line">
          {commissions.map((r) => (
            <div key={r.key} className="flex flex-wrap items-center gap-3 p-4">
              <div className="flex-1 text-sm font-bold">{r.label || r.key}</div>
              <input
                className="input !w-20 text-center"
                aria-label={r.label || r.key}
                dir="ltr"
                inputMode="numeric"
                value={drafts[r.key] ?? ""}
                onChange={(e) =>
                  setDrafts({ ...drafts, [r.key]: e.target.value })
                }
              />
              <span className="text-sm text-muted">٪</span>
              <button className="btn-ghost" onClick={() => save(r.key)}>
                ذخیره
              </button>
            </div>
          ))}
        </div>
        <p className="border-t border-line px-4 py-3 text-xs leading-5 text-muted">
          کمیسیون اپراتور آزاد و موسسه جداگانه محاسبه می‌شود — هنگام صدور
          فاکتور، درصد متناسب با نوع مجری کسر می‌گردد.
        </p>
      </div>

      {/* بقیه تنظیمات */}
      <div className="card !p-0 divide-y divide-line">
        {others.map((r) => (
          <div
            key={r.key}
            className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center"
          >
            <div className="flex-1 text-sm font-bold">{r.label || r.key}</div>
            <input
              className="input sm:max-w-xs sm:flex-1"
              aria-label={r.label || r.key}
              value={drafts[r.key] ?? ""}
              onChange={(e) =>
                setDrafts({ ...drafts, [r.key]: e.target.value })
              }
            />
            <button className="btn-ghost" onClick={() => save(r.key)}>
              ذخیره
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
