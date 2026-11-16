"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { Alert, Spinner, Stars, StatusBadge } from "@/components/ui";
import Icon from "@/components/Icon";
import { useWorkspaceHeader } from "@/components/WorkspaceHeader";
import OperatorStats from "@/components/OperatorStats";
import { faDate, money, WALLET_KIND_FA } from "@/lib/types";

interface Detail {
  id: number;
  phone: string;
  fullName: string;
  role: string;
  status: string;
  isOnline: boolean;
  avgRating: number;
  ratingCount: number;
  nationalId: string | null;
  email: string | null;
  birthDate: string | null;
  address: string;
  postalCode: string;
  sheba: string | null;
  instituteId: number | null;
  instituteName: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  walletBalance: number;
  activity: {
    orders: {
      id: number;
      title: string;
      status: string;
      amount: number;
      role: string | null;
      createdAt: string | null;
    }[];
    transactions: {
      id: number;
      kind: string;
      amount: number;
      description: string;
      createdAt: string | null;
    }[];
    supportChats: { id: number; status: string; createdAt: string | null }[];
    walletCharges: {
      id: number;
      amount: number;
      status: string;
      createdAt: string | null;
    }[];
  };
}

const ROLE_FA: Record<string, string> = {
  customer: "مشتری",
  operator: "اپراتور",
  institute_manager: "مدیر موسسه",
  support: "کارمند",
  admin: "ادمین/مالک",
};

export default function AdminUserDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    nationalId: "",
    address: "",
    postalCode: "",
    sheba: "",
    role: "",
  });

  const load = useCallback(() => {
    api
      .get<Detail>(`/api/admin/users/${id}`)
      .then((x) => {
        setD(x);
        setForm({
          fullName: x.fullName ?? "",
          phone: x.phone ?? "",
          email: x.email ?? "",
          nationalId: x.nationalId ?? "",
          address: x.address ?? "",
          postalCode: x.postalCode ?? "",
          sheba: x.sheba ?? "",
          role: x.role,
        });
      })
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useWorkspaceHeader({ title: d ? `جزئیات ${d.fullName}` : undefined }, !!d);

  if (error && !d) return <Alert>{error}</Alert>;
  if (!d) return <Spinner />;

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

  const saveEdit = () =>
    act(
      () =>
        api.patch(`/api/admin/users/${d.id}`, {
          fullName: form.fullName,
          phone: form.phone,
          email: form.email,
          nationalId: form.nationalId,
          address: form.address,
          postalCode: form.postalCode,
          sheba: form.sheba,
          role: form.role !== d.role ? form.role : undefined,
        }),
      "اطلاعات کاربر ذخیره شد",
    );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title ">جزئیات کاربر</h1>
      </div>

      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      {/* هدر کاربر */}
      <div className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold">{d.fullName || "—"}</h2>
              <StatusBadge status={d.status} />
              {d.isOnline && (
                <span className="text-xs text-success">● آنلاین</span>
              )}
            </div>
            <div className="mt-1 text-sm text-muted" dir="ltr">
              {d.phone}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {d.role === "customer" && (
              <button
                className="btn-ghost text-sm"
                onClick={() => router.push(`/admin/users/${d.id}/vault`)}
                title="مشاهده بانک مدارک مشتری (فقط خواندنی)"
              >
                <Icon name="archive" size={15} /> بانک مدارک
              </button>
            )}
            <button
              className="btn-ghost text-sm"
              onClick={() => setEditOpen(!editOpen)}
            >
              <Icon name="pencil" size={15} /> ویرایش اطلاعات
            </button>
            {d.status !== "active" && (
              <button
                className="btn-success text-sm"
                onClick={() =>
                  act(
                    () =>
                      api.post(`/api/admin/users/${d.id}/status`, {
                        status: "active",
                      }),
                    "کاربر فعال شد",
                  )
                }
              >
                <Icon name="check" size={15} /> فعال‌سازی
              </button>
            )}
            {d.status !== "suspended" && d.role !== "admin" && (
              <button
                className="btn-ghost text-sm !border-warn/50 text-warn"
                onClick={() =>
                  act(
                    () =>
                      api.post(`/api/admin/users/${d.id}/status`, {
                        status: "suspended",
                      }),
                    "کاربر معلق شد",
                  )
                }
              >
                ⏸ تعلیق
              </button>
            )}
            {d.role !== "admin" && (
              <button
                className="btn-danger text-sm"
                onClick={() => {
                  if (
                    confirm(
                      `کاربر «${d.fullName}» به‌همراه سفارش‌هایش حذف شود؟ این عمل بازگشت‌پذیر نیست.`,
                    )
                  ) {
                    act(async () => {
                      await api.del(`/api/admin/users/${d.id}`);
                      router.push("/admin/users");
                    }, "کاربر حذف شد");
                  }
                }}
              >
                🗑 حذف کاربر
              </button>
            )}
          </div>
        </div>

        {/* ویرایش */}
        {editOpen && (
          <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
            <Field
              label="نام و نام خانوادگی"
              value={form.fullName}
              onChange={(v) => setForm({ ...form, fullName: v })}
            />
            <Field
              label="شماره موبایل"
              value={form.phone}
              onChange={(v) => setForm({ ...form, phone: v })}
              ltr
            />
            <Field
              label="ایمیل"
              value={form.email}
              onChange={(v) => setForm({ ...form, email: v })}
              ltr
            />
            <Field
              label="کد ملی"
              value={form.nationalId}
              onChange={(v) => setForm({ ...form, nationalId: v })}
              ltr
            />
            <Field
              label="آدرس"
              value={form.address}
              onChange={(v) => setForm({ ...form, address: v })}
            />
            <Field
              label="کد پستی"
              value={form.postalCode}
              onChange={(v) => setForm({ ...form, postalCode: v })}
              ltr
            />
            <Field
              label="شماره شبا"
              value={form.sheba}
              onChange={(v) => setForm({ ...form, sheba: v })}
              ltr
            />
            <div>
              <label className="field">
                <span className="label">نقش</span>
                <select
                  className="input"
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                >
                  {Object.entries(ROLE_FA).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <button className="btn-primary flex-1" onClick={saveEdit}>
                ذخیره تغییرات
              </button>
              <button className="btn-ghost" onClick={() => setEditOpen(false)}>
                انصراف
              </button>
            </div>
          </div>
        )}

        {/* مشخصات */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-4 text-sm sm:grid-cols-3">
          <Info label="نقش" value={ROLE_FA[d.role] ?? d.role} />
          <Info label="وضعیت" value={<StatusBadge status={d.status} />} />
          <Info
            label="موجودی کیف پول"
            value={<b className="text-success">{money(d.walletBalance)}</b>}
          />
          <Info label="کد ملی" value={d.nationalId || "—"} ltr />
          <Info label="ایمیل" value={d.email || "—"} ltr />
          <Info label="تاریخ تولد" value={d.birthDate || "—"} />
          <Info label="موسسه" value={d.instituteName || "—"} />
          <Info
            label="امتیاز"
            value={<Stars value={d.avgRating} size="text-xs" />}
          />
          <Info label="شبا" value={d.sheba || "—"} ltr />
          <Info label="آدرس" value={d.address || "—"} />
          <Info label="کد پستی" value={d.postalCode || "—"} ltr />
          <Info label="عضویت" value={faDate(d.createdAt)} />
        </div>
      </div>

      {/* مدارک ثبت‌نام اپراتور — فایل‌ها برای بررسی مدیر */}
      {(d.role === "operator" || d.role === "institute_manager") && (
        <OperatorDocuments userId={d.id} />
      )}

      {/* نمودار عملکرد اپراتور (برای مدیریت بهتر و دیدن نقاط ضعف) */}
      {(d.role === "operator" || d.role === "institute_manager") && (
        <div className="card space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <Icon name="dashboard" size={16} className="text-accent" />
            نمودار عملکرد و مهارت‌ها
          </h2>
          <OperatorStats endpoint={`/api/admin/users/${d.id}/stats`} />
        </div>
      )}

      {/* تاریخچه فعالیت */}
      <div className="card">
        <h2 className="border-b border-line p-4 text-sm font-bold">
          تاریخچه فعالیت
        </h2>

        <Section title={`سفارش‌ها (${d.activity.orders.length})`}>
          {d.activity.orders.map((o) => (
            <div
              key={o.id}
              className="flex items-center justify-between px-4 py-2.5 text-sm"
            >
              <div>
                <span className="font-bold">#{o.id}</span> — {o.title}
                <span className="mr-2 text-[13px] text-muted">
                  (
                  {o.role === "customer"
                    ? "به‌عنوان مشتری"
                    : "به‌عنوان اپراتور"}
                  )
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs">{money(o.amount)}</span>
                <StatusBadge status={o.status} />
              </div>
            </div>
          ))}
          {d.activity.orders.length === 0 && (
            <p className="px-4 py-3 text-xs text-muted">سفارشی ندارد</p>
          )}
        </Section>

        <Section title={`گردش مالی (${d.activity.transactions.length})`}>
          {d.activity.transactions.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between px-4 py-2.5 text-sm"
            >
              <div>
                <div className="font-bold">
                  {WALLET_KIND_FA[t.kind] ?? t.kind}
                </div>
                <div className="text-[13px] text-muted">
                  {t.description} · {faDate(t.createdAt)}
                </div>
              </div>
              <span className="font-bold text-success">{money(t.amount)}</span>
            </div>
          ))}
          {d.activity.transactions.length === 0 && (
            <p className="px-4 py-3 text-xs text-muted">گردشی ندارد</p>
          )}
        </Section>

        <Section
          title={`درخواست‌های شارژ (${d.activity.walletCharges.length})`}
        >
          {d.activity.walletCharges.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between px-4 py-2.5 text-sm"
            >
              <span>
                {money(c.amount)} · {faDate(c.createdAt)}
              </span>
              <StatusBadge
                status={
                  c.status === "approved"
                    ? "active"
                    : c.status === "rejected"
                      ? "rejected"
                      : "pending"
                }
              />
            </div>
          ))}
          {d.activity.walletCharges.length === 0 && (
            <p className="px-4 py-3 text-xs text-muted">درخواستی ندارد</p>
          )}
        </Section>
      </div>
    </div>
  );
}

/** مدارک ثبت‌نام اپراتور — فقط خواندنی، با پیش‌نمایش و دانلود فایل */
function OperatorDocuments({ userId }: { userId: number }) {
  const [docs, setDocs] = useState<
    | {
        id: number | null;
        docType: string;
        label: string;
        fileUrl: string;
        fileName: string;
        note: string;
      }[]
    | null
  >(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<{ documents: any[] }>(`/api/admin/users/${userId}/documents`)
      .then((r) => setDocs(r.documents ?? []))
      .catch((e) => {
        setError(e.message);
        setDocs([]);
      });
  }, [userId]);

  return (
    <div className="card space-y-3 p-5">
      <h2 className="flex items-center gap-2 text-sm font-bold">
        <Icon name="clip" size={16} className="text-accent" />
        مدارک ثبت‌نام اپراتور
      </h2>

      {error && <Alert>{error}</Alert>}

      {docs === null ? (
        <Spinner />
      ) : docs.length === 0 ? (
        <p className="text-xs text-muted">
          مدارکی برای این اپراتور ثبت نشده است.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {docs.map((doc) => {
            const url = fileUrl(doc.fileUrl);
            const isImage = /\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(doc.fileUrl);
            return (
              <div
                key={doc.id ?? doc.fileUrl}
                className="overflow-hidden rounded-xl border border-line bg-panel2/30"
              >
                {/* پیش‌نمایش */}
                <a
                  href={url ?? "#"}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-32 items-center justify-center overflow-hidden bg-panel"
                >
                  {isImage && url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={url}
                      alt={doc.label}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-muted">
                      <Icon name="doc" size={30} />
                      <span className="text-[12px]">پیش‌نمایش ندارد</span>
                    </div>
                  )}
                </a>

                <div className="space-y-1.5 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{doc.label}</span>
                    <a
                      href={url ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                      download
                      className="btn-ghost !px-2 !py-1 text-[12px]"
                      title="دانلود فایل اصلی"
                    >
                      <Icon name="upload" size={12} /> دانلود
                    </a>
                  </div>
                  {doc.fileName && (
                    <div
                      className="truncate text-[12px] text-muted"
                      dir="ltr"
                      title={doc.fileName}
                    >
                      {doc.fileName}
                    </div>
                  )}
                  {doc.note && (
                    <p className="text-[13px] leading-5 text-muted">
                      {doc.note}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Info({
  label,
  value,
  ltr,
}: {
  label: string;
  value: React.ReactNode;
  ltr?: boolean;
}) {
  return (
    <div>
      <div className="text-[13px] text-muted">{label}</div>
      <div
        className={ltr ? "text-sm" : "text-sm"}
        dir={ltr ? "ltr" : undefined}
      >
        {value}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  ltr,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  ltr?: boolean;
}) {
  return (
    <div>
      <label className="field">
        <span className="label">{label}</span>
        <input
          className="input"
          dir={ltr ? "ltr" : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-line last:border-0">
      <div className="bg-panel2/40 px-4 py-2 text-xs font-bold text-muted">
        {title}
      </div>
      <div className="divide-y divide-line/50">{children}</div>
    </div>
  );
}
