"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import { useWorkspaceHeader } from "@/components/WorkspaceHeader";
import { money } from "@/lib/types";
import { useAuth } from "@/lib/store";
import LandingImageInput from "@/components/marketing/LandingImageInput";

interface ServiceItem {
  id: number;
  name: string;
  basePrice: number;
  description: string;
  coverImage?: string | null;
  isActive: boolean;
  sortOrder: number;
}

interface ServiceType {
  id: number;
  name: string;
  description: string;
  isActive: boolean;
  sortOrder: number;
  items: ServiceItem[];
}

/** مدیریت کامل زیرخدمت‌های یک خدمت: افزودن، ویرایش (✏️) و حذف (✖️) */
export default function ServiceItemsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const isOwner = useAuth((state) => state.user?.role === "admin");
  const [t, setT] = useState<ServiceType | null>(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  // افزودن
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newImage, setNewImage] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  // ویرایش
  const [editId, setEditId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editImage, setEditImage] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .get<ServiceType[]>("/api/services/admin/types")
      .then((rows) => {
        const found = rows.find((x) => String(x.id) === id);
        if (found) setT(found);
        else setError("خدمت یافت نشد");
      })
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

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

  useWorkspaceHeader({ title: t?.name }, !!t);

  if (!t) return error ? <Alert>{error}</Alert> : <Spinner />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title flex items-center gap-2">
          <Icon name="box" size={20} className="text-accent" />
          {t.name}
        </h1>
      </div>

      {ok && <Alert tone="success">{ok}</Alert>}
      {error && <Alert>{error}</Alert>}

      <div className="card divide-y divide-line">
        <div className="flex items-center justify-between p-4">
          <span className="text-sm font-bold">
            زیرخدمت‌ها ({t.items.length})
          </span>
          <button
            className="btn-primary text-sm"
            onClick={() => setShowAdd(!showAdd)}
          >
            <Icon name="plus" size={15} />
            زیرخدمت جدید
          </button>
        </div>

        {/* فرم افزودن */}
        {showAdd && (
          <div className="space-y-2 bg-panel2/40 p-4">
            <div className="flex flex-wrap gap-2">
              <input
                aria-label="نام زیرخدمت"
                className="input flex-1 min-w-[160px]"
                placeholder="نام زیرخدمت (مثلاً: تنظیم اظهارنامه)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <input
                aria-label="قیمت پایه (تومان)"
                className="input w-40"
                dir="ltr"
                inputMode="numeric"
                placeholder="قیمت پایه (تومان)"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
              />
            </div>
            <input
              aria-label="توضیحات زیرخدمت"
              className="input"
              placeholder="توضیح (اختیاری)"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
            />
            {isOwner && <LandingImageInput label="تصویر کارت خدمت" value={newImage} onChange={setNewImage} />}
            <div className="flex gap-2">
              <button
                className="btn-primary flex-1"
                disabled={!newName.trim()}
                onClick={() =>
                  wrap(
                    () =>
                      api.post("/api/services/admin/items", {
                        serviceTypeId: t.id,
                        name: newName,
                        basePrice: Number(newPrice) || 0,
                        description: newDesc,
                        ...(isOwner ? { coverImage: newImage } : {}),
                      }),
                    "زیرخدمت اضافه شد",
                  ).then(() => {
                    setNewName("");
                    setNewPrice("");
                    setNewDesc("");
                    setNewImage(null);
                    setShowAdd(false);
                  })
                }
              >
                ذخیره
              </button>
              <button className="btn-ghost" onClick={() => setShowAdd(false)}>
                انصراف
              </button>
            </div>
          </div>
        )}

        {/* لیست زیرخدمت‌ها */}
        {t.items.map((it) => (
          <div key={it.id} className="p-4">
            {editId === it.id ? (
              /* ویرایش */
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    aria-label="نام خدمت"
                    className="input flex-1 min-w-[160px]"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                  <input
                    aria-label="قیمت پایه (تومان)"
                    className="input w-40"
                    dir="ltr"
                    inputMode="numeric"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                  />
                </div>
                <input
                  aria-label="توضیحات خدمت"
                  className="input"
                  placeholder="توضیح"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                />
                {isOwner && <LandingImageInput label="تصویر کارت خدمت" value={editImage} onChange={setEditImage} />}
                <div className="flex gap-2">
                  <button
                    className="btn-primary flex-1"
                    onClick={() =>
                      wrap(
                        () =>
                          api.patch(`/api/services/admin/items/${it.id}`, {
                            serviceTypeId: t.id,
                            name: editName,
                            basePrice: Number(editPrice) || 0,
                            description: editDesc,
                            ...(isOwner ? { coverImage: editImage } : {}),
                            isActive: it.isActive,
                            sortOrder: it.sortOrder,
                          }),
                        "ذخیره شد",
                      ).then(() => setEditId(null))
                    }
                  >
                    ذخیره
                  </button>
                  <button className="btn-ghost" onClick={() => setEditId(null)}>
                    انصراف
                  </button>
                </div>
              </div>
            ) : (
              /* نمایش */
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div
                    className={`text-sm font-bold ${it.isActive ? "" : "text-muted line-through"}`}
                  >
                    {it.name}
                    {!it.isActive && (
                      <span className="badge mr-2 bg-warn/10 text-warn">
                        غیرفعال
                      </span>
                    )}
                  </div>
                  {it.description && (
                    <div className="mt-0.5 text-xs text-muted">
                      {it.description}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-warn">
                    {money(it.basePrice)}
                  </span>
                  {/* ویرایش */}
                  <button
                    className="flex h-8 w-8 items-center justify-center rounded-full text-accent transition-colors hover:bg-accent/10"
                    title="ویرایش"
                    onClick={() => {
                      setEditId(it.id);
                      setEditName(it.name);
                      setEditPrice(String(it.basePrice));
                      setEditDesc(it.description ?? "");
                      setEditImage(it.coverImage ?? null);
                    }}
                  >
                    <Icon name="pencil" size={15} />
                  </button>
                  {/* فعال/غیرفعال */}
                  <button
                    className="flex h-8 items-center rounded-full px-2 text-xs text-warn transition-colors hover:bg-warn/10"
                    onClick={() =>
                      wrap(
                        () =>
                          api.patch(`/api/services/admin/items/${it.id}`, {
                            serviceTypeId: t.id,
                            name: it.name,
                            basePrice: it.basePrice,
                            description: it.description,
                            isActive: !it.isActive,
                            sortOrder: it.sortOrder,
                          }),
                        "ذخیره شد",
                      )
                    }
                  >
                    {it.isActive ? "غیرفعال" : "فعال"}
                  </button>
                  {/* حذف */}
                  <button
                    className="flex h-8 w-8 items-center justify-center rounded-full text-danger transition-colors hover:bg-danger/10"
                    title="حذف"
                    onClick={() => {
                      if (confirm(`زیرخدمت «${it.name}» حذف شود؟`)) {
                        wrap(
                          () => api.del(`/api/services/admin/items/${it.id}`),
                          "حذف شد",
                        );
                      }
                    }}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}

        {t.items.length === 0 && !showAdd && (
          <p className="p-6 text-center text-sm text-muted">
            هنوز زیرخدمتی ندارید — یکی اضافه کنید
          </p>
        )}
      </div>
    </div>
  );
}
