"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import Icon from "@/components/Icon";

export interface PermItem {
  key: string;
  label: string;
  desc: string;
}
export interface PermGroup {
  key: string;
  label: string;
  hint: string;
  items: PermItem[];
}

export interface PermCatalog {
  groups: PermGroup[];
  allKeys: string[];
}

/** واکشی کاتالوگ دسترسی‌ها از بک‌اند (منبع واحد حقیقت). */
export function usePermCatalog(): {
  catalog: PermCatalog | null;
  loading: boolean;
  error: string;
} {
  const [catalog, setCatalog] = useState<PermCatalog | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    api
      .get<PermCatalog>("/api/admin/staff/permissions-catalog")
      .then((d) => alive && setCatalog(d))
      .catch((e: any) => alive && setError(e.message || "بارگذاری دسترسی‌ها ناموفق بود"));
    return () => {
      alive = false;
    };
  }, []);

  return { catalog, loading: !catalog && !error, error };
}

type PermValue = Record<string, boolean>;

/** انتخاب همه/هیچ در یک گروه */
function toggleGroup(
  g: PermGroup,
  next: PermValue,
  value: boolean,
): PermValue {
  const out = { ...next };
  for (const i of g.items) out[i.key] = value;
  return out;
}

/**
 * جدول انتخاب دسترسی، گروه‌بندی‌شده و با توضیح هر مورد.
 * برای ساخت کارمند و ویرایش دسترسی‌های موجود، هر دو استفاده می‌شود.
 */
export default function PermissionPicker({
  catalog,
  value,
  onChange,
  /** دسترسی‌هایی که پنل‌دار فعلی ندارد و پسنده نمی‌تواند بدهد */
  lockedKeys = [],
  disabled = false,
}: {
  catalog: PermCatalog;
  value: PermValue;
  onChange: (v: PermValue) => void;
  lockedKeys?: string[];
  disabled?: boolean;
}) {
  const locked = useMemo(() => new Set(lockedKeys), [lockedKeys]);

  const countIn = (g: PermGroup) => g.items.filter((i) => value[i.key]).length;
  const total = catalog.allKeys.length;
  const chosen = catalog.allKeys.filter((k) => value[k]).length;

  return (
    <div className="space-y-3">
      {/* نوار خلاصه: چند دسترسی از چند تا انتخاب شده */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-ink/[0.02] px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold">
            {chosen} دسترسی از {total}
          </span>
          <div className="h-1.5 w-32 overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-accent transition-all"
              style={{ width: `${total ? (chosen / total) * 100 : 0}%` }}
            />
          </div>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            disabled={disabled}
            className="btn-quiet text-[11px]"
            onClick={() => {
              const all: PermValue = {};
              for (const k of catalog.allKeys) all[k] = true;
              onChange(all);
            }}
          >
            انتخاب همه
          </button>
          <button
            type="button"
            disabled={disabled}
            className="btn-quiet text-[11px]"
            onClick={() => onChange({})}
          >
            پاک کردن همه
          </button>
        </div>
      </div>

      {/* گروه‌ها */}
      <div className="space-y-2">
        {catalog.groups.map((g) => {
          const n = countIn(g);
          const full = n === g.items.length;
          return (
            <div
              key={g.key}
              className="rounded-xl border border-line p-3 transition-colors"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold">{g.label}</span>
                    <span
                      className={`badge text-[10px] ${
                        n
                          ? "bg-accent/10 text-accent"
                          : "bg-ink/5 text-muted"
                      }`}
                    >
                      {n} از {g.items.length}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] leading-4 text-muted">
                    {g.hint}
                  </p>
                </div>
                {g.items.length > 1 && (
                  <button
                    type="button"
                    disabled={disabled}
                    className="btn-quiet text-[11px]"
                    onClick={() =>
                      onChange(toggleGroup(g, value, !full))
                    }
                  >
                    {full ? "هیچ‌کدام" : "همهٔ این گروه"}
                  </button>
                )}
              </div>

              <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                {g.items.map((i) => {
                  const isLocked = locked.has(i.key);
                  return (
                    <label
                      key={i.key}
                      title={isLocked ? "این دسترسی را خودتان ندارید" : undefined}
                      className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-right transition-colors ${
                        value[i.key]
                          ? "border-accent/60 bg-accent/[0.07]"
                          : "border-line hover:bg-ink/[0.02]"
                      } ${isLocked ? "opacity-45" : ""}`}
                    >
                      <input
                        type="checkbox"
                        disabled={disabled || isLocked}
                        checked={!!value[i.key]}
                        onChange={(e) =>
                          onChange({
                            ...value,
                            [i.key]: e.target.checked,
                          })
                        }
                        className="mt-0.5 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1 text-xs font-bold">
                          {i.label}
                          {isLocked && (
                            <Icon name="lock" size={11} />
                          )}
                        </span>
                        <span className="mt-0.5 block text-[10px] leading-4 text-muted">
                          {i.desc}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}