"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import { money } from "@/lib/types";

interface ServiceItem {
  id: number;
  name: string;
  basePrice: number;
  description?: string;
  isActive: boolean;
  sortOrder: number;
}

interface ServiceType {
  id: number;
  name: string;
  description?: string;
  isActive: boolean;
  sortOrder: number;
  items: ServiceItem[];
}

/**
 * نرخنامه مالک - نمایش به صورت کارت خدمت:
 * ✏️ مداد = ویرایش خدمت، ✖️ ضربدر = حذف خدمت، «جزئیات» = صفحه مدیریت زیرخدمت‌ها
 */
export default function RateCardPage() {
  const [types, setTypes] = useState<ServiceType[] | null>(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [newType, setNewType] = useState("");

  const [editId, setEditId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");

  const load = () =>
    api
      .get<ServiceType[]>("/api/services/admin/types")
      .then(setTypes)
      .catch((e) => {
        setError(e.message);
        setTypes([]);
      });

  useEffect(() => {
    load();
  }, []);

  const flash = (msg: string) => {
    setOk(msg);
    setTimeout(() => setOk(""), 2000);
  };

  const wrap = async (fn: () => Promise<unknown>, msg: string) => {
    setError("");
    try {
      await fn();
      flash(msg);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (!types) return <Spinner />;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="page-title ">نرخنامه خدمات</h1>
        <p className="mt-1 text-sm text-muted">
          کارت‌های خدمت — با دکمه ویرایش، حذف و «جزئیات» برای مدیریت زیرخدمت‌ها.
        </p>
      </div>

      {ok && <Alert tone="success">{ok}</Alert>}
      {error && <Alert>{error}</Alert>}

      {/* افزودن خدمت جدید */}
      <div className="card flex gap-2 p-4">
        <input
          aria-label="نام خدمت"
          className="input flex-1"
          placeholder="نام خدمت جدید (مثلاً: امور مالیاتی)"
          value={newType}
          onChange={(e) => setNewType(e.target.value)}
          onKeyDown={(e) =>
            e.key === "Enter" &&
            newType.trim() &&
            wrap(
              () => api.post("/api/services/admin/types", { name: newType }),
              "خدمت اضافه شد",
            ).then(() => setNewType(""))
          }
        />
        <button
          className="btn-primary"
          disabled={!newType.trim()}
          onClick={() =>
            wrap(
              () => api.post("/api/services/admin/types", { name: newType }),
              "خدمت اضافه شد",
            ).then(() => setNewType(""))
          }
        >
          <Icon name="plus" size={15} />
          خدمت جدید
        </button>
      </div>

      {types.length === 0 ? (
        <div className="card p-8 text-center text-sm text-muted">
          هنوز خدمتی ثبت نشده
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {types.map((t) => (
            <div
              key={t.id}
              className={`card relative p-5 ${!t.isActive ? "opacity-60" : ""}`}
            >
              {/* ✖️ حذف */}
              <button
                className="absolute left-3 top-3 flex h-7 w-7 items-center justify-center rounded-full text-danger transition-colors hover:bg-danger/10"
                title="حذف خدمت"
                onClick={() => {
                  if (confirm(`خدمت «${t.name}» و همه زیرخدمت‌هایش حذف شود؟`)) {
                    wrap(
                      () => api.del(`/api/services/admin/types/${t.id}`),
                      "حذف شد",
                    );
                  }
                }}
              >
                <Icon name="trash" size={15} />
              </button>

              {editId === t.id ? (
                /* حالت ویرایش */
                <div className="space-y-2">
                  <input
                    aria-label="نام خدمت"
                    className="input"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="نام خدمت"
                  />
                  <textarea
                    aria-label="توضیحات خدمت"
                    className="input min-h-[60px]"
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder="توضیح (اختیاری)"
                  />
                  <div className="flex gap-2">
                    <button
                      className="btn-primary flex-1"
                      onClick={() =>
                        wrap(
                          () =>
                            api.patch(`/api/services/admin/types/${t.id}`, {
                              name: editName,
                              description: editDesc,
                              isActive: t.isActive,
                              sortOrder: t.sortOrder,
                            }),
                          "ذخیره شد",
                        ).then(() => setEditId(null))
                      }
                    >
                      ذخیره
                    </button>
                    <button
                      className="btn-ghost"
                      onClick={() => setEditId(null)}
                    >
                      انصراف
                    </button>
                  </div>
                </div>
              ) : (
                /* نمایش کارت */
                <>
                  <div className="mb-2 flex items-start gap-2 pl-8">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/10 text-accent">
                      <Icon name="box" size={20} />
                    </span>
                    <div className="flex-1">
                      <h2 className="text-base font-semibold leading-6">
                        {t.name}
                      </h2>
                      {t.description && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted">
                          {t.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mb-3 flex items-center gap-2">
                    {!t.isActive && (
                      <span className="badge bg-warn/10 text-warn">
                        غیرفعال
                      </span>
                    )}
                    <span className="badge bg-line text-muted">
                      {t.items.length} زیرخدمت
                    </span>
                    {t.items.length > 0 && (
                      <span className="text-[11px] text-muted">
                        از {money(Math.min(...t.items.map((i) => i.basePrice)))}
                      </span>
                    )}
                  </div>

                  {/* پیش‌نمایش زیرخدمت‌ها */}
                  <div className="mb-3 space-y-1">
                    {t.items.slice(0, 3).map((it) => (
                      <div
                        key={it.id}
                        className="flex items-center justify-between text-xs text-muted"
                      >
                        <span className={it.isActive ? "" : "line-through"}>
                          {it.name}
                        </span>
                        <span className="text-warn">{money(it.basePrice)}</span>
                      </div>
                    ))}
                    {t.items.length > 3 && (
                      <div className="text-[11px] text-muted">
                        + {t.items.length - 3} مورد دیگر...
                      </div>
                    )}
                  </div>

                  {/* ✏️ ویرایش | جزئیات */}
                  <div className="flex gap-2 border-t border-line pt-3">
                    <button
                      className="btn-ghost flex-1 text-sm"
                      title="ویرایش خدمت"
                      onClick={() => {
                        setEditId(t.id);
                        setEditName(t.name);
                        setEditDesc(t.description ?? "");
                      }}
                    >
                      <Icon name="pencil" size={15} /> ویرایش
                    </button>
                    <Link
                      href={`/admin/rate-card/${t.id}`}
                      className="btn-primary flex-1 text-center text-sm"
                    >
                      جزئیات
                    </Link>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
