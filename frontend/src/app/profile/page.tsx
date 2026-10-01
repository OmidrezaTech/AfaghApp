"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { useAuth } from "@/lib/store";
import Shell from "@/components/Shell";
import { Alert, Spinner, Stars } from "@/components/ui";
import Icon from "@/components/Icon";
import type { User } from "@/lib/types";

interface InstituteInfo {
  id: number;
  name: string;
  status: string;
  sheba: string | null;
  isManager: boolean;
}

interface PendingInvite {
  id: number;
  code: string;
  instituteName: string | null;
}

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  // فرم
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [address, setAddress] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [sheba, setSheba] = useState("");

  // موسسه
  const [institute, setInstitute] = useState<InstituteInfo | null | undefined>(undefined);
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [joinCode, setJoinCode] = useState("");
  const [newInstituteName, setNewInstituteName] = useState("");

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName ?? "");
    setSheba(user.sheba ?? "");
    api
      .get<User>("/api/users/me")
      .then((u) => {
        setEmail(u.email ?? "");
        setBirthDate(u.birthDate ?? "");
        setAddress(u.address ?? "");
        setPostalCode(u.postalCode ?? "");
        setSheba(u.sheba ?? "");
      })
      .catch(() => {});

    api.get<InstituteInfo | null>("/api/users/my-institute").then(setInstitute).catch(() => setInstitute(null));
    api.get<PendingInvite[]>("/api/users/institute/invites").then(setInvites).catch(() => {});
  }, [user]);

  const save = async () => {
    setError("");
    setOk("");
    try {
      const updated = await api.patch<User>("/api/users/me", {
        fullName,
        email,
        birthDate,
        address,
        postalCode,
        sheba,
      });
      setUser({ ...user!, ...updated });
      setEditing(false);
      setOk("پروفایل ذخیره شد");
    } catch (e: any) {
      setError(e.message);
    }
  };

  const uploadAvatar = async (f: File) => {
    setError("");
    try {
      const form = new FormData();
      form.append("file", f);
      const r = await api.postForm<{ fileUrl: string }>("/api/users/me/avatar", form);
      setUser({ ...user!, avatarUrl: r.fileUrl } as User);
      setOk("عکس پروفایل بروزرسانی شد");
    } catch (e: any) {
      setError(e.message);
    }
  };

  const joinByCode = async () => {
    setError("");
    setOk("");
    try {
      const r = await api.post<{ instituteName: string }>("/api/users/institute/join", { code: joinCode });
      setOk(`به موسسه «${r.instituteName}» پیوستید`);
      setJoinCode("");
      api.get<InstituteInfo | null>("/api/users/my-institute").then(setInstitute);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const createInstitute = async () => {
    setError("");
    setOk("");
    try {
      await api.post("/api/users/institute", { name: newInstituteName });
      setOk("موسسه ساخته شد و در انتظار تایید ادمین است");
      setNewInstituteName("");
      api.get<InstituteInfo | null>("/api/users/my-institute").then(setInstitute);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const acceptInvite = async (code: string) => {
    setJoinCode(code);
    await joinByCode();
  };

  if (!user) return <Spinner />;

  const isOperator = user.role === "operator" || user.role === "institute_manager";

  return (
    <Shell>
      <div className="space-y-4">
        <h1 className="text-xl font-black">پروفایل من</h1>

        {ok && <Alert tone="success">{ok}</Alert>}
        {error && <Alert>{error}</Alert>}

        {/* کارت هویت */}
        <div className="card flex items-center gap-4 p-5">
          <label className="relative cursor-pointer">
            {user.avatarUrl ? (
              <Image
                src={fileUrl(user.avatarUrl)!}
                alt="عکس پروفایل"
                width={64}
                height={64}
                className="h-16 w-16 rounded-full border border-line object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-panel text-muted">
                <Icon name="user" size={28} />
              </div>
            )}
            <span className="absolute -bottom-1 -left-1 rounded-full bg-brand px-1.5 py-0.5 text-[10px]">
              ویرایش
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && uploadAvatar(e.target.files[0])}
            />
          </label>
          <div className="flex-1">
            <div className="text-lg font-black">{user.fullName}</div>
            <div className="text-sm text-muted" dir="ltr">{user.phone}</div>
            <div className="mt-1 flex items-center gap-2 text-xs">
              <RoleBadge role={user.role} />
              <StatusBadge status={user.status} />
              {isOperator && <Stars value={user.avgRating} size="text-xs" />}
            </div>
          </div>
        </div>

        {/* اطلاعات جزئی */}
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold">مشخصات شخصی</h2>
            <button className="text-sm text-brand" onClick={() => setEditing(!editing)}>
              {editing ? "انصراف" : "ویرایش"}
            </button>
          </div>

          {editing ? (
            <div className="space-y-3">
              <div>
                <label className="label">نام و نام خانوادگی</label>
                <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div>
                <label className="label">ایمیل</label>
                <input className="input" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div>
                <label className="label">تاریخ تولد (۱۳۷۰/۰۱/۰۱)</label>
                <input className="input" dir="ltr" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
              </div>
              <div>
                <label className="label">آدرس</label>
                <textarea className="input min-h-[70px]" value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              <div>
                <label className="label">کد پستی</label>
                <input className="input" dir="ltr" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
              </div>
              {isOperator && (
                <div>
                  <label className="label">شماره شبا (برای تسویه)</label>
                  <input className="input" dir="ltr" placeholder="IR..." value={sheba} onChange={(e) => setSheba(e.target.value)} />
                </div>
              )}
              <button className="btn-primary w-full" onClick={save}>ذخیره تغییرات</button>
            </div>
          ) : (
            <div className="space-y-2 text-sm">
              <Row label="شماره همراه (نام کاربری)" value={user.phone} ltr />
              <Row label="سطح دسترسی" value={<RoleBadge role={user.role} />} />
              <Row label="ایمیل" value={user.email ?? "—"} />
              <Row label="تاریخ تولد" value={user.birthDate ?? "—"} />
              <Row label="کد ملی" value={user.nationalId ?? "—"} />
              <Row label="آدرس" value={user.address ?? "—"} />
              <Row label="کد پستی" value={user.postalCode ?? "—"} />
              {isOperator && <Row label="شماره شبا" value={user.sheba ?? "—"} ltr />}
            </div>
          )}
        </div>

        {/* بخش موسسه - فقط برای اپراتور/مدیر موسسه */}
        {isOperator && (
          <div className="card space-y-4 p-5">
            <h2 className="text-sm font-bold">موسسه</h2>

            {institute === undefined ? (
              <Spinner />
            ) : institute === null ? (
              <div className="space-y-4">
                {invites.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs text-muted">دعوت‌نامه‌های در انتظار شما:</div>
                    {invites.map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between rounded-xl border border-brand/40 bg-brand/5 p-3">
                        <span className="text-sm">
                          موسسه «{inv.instituteName}» — کد: <span className="font-mono">{inv.code}</span>
                        </span>
                        <button className="btn-primary !py-1.5 text-xs" onClick={() => acceptInvite(inv.code)}>
                          پیوستن
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <label className="label">پیوستن با کد دعوت</label>
                  <div className="flex gap-2">
                    <input
                      className="input flex-1"
                      dir="ltr"
                      placeholder="کد دعوت"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value)}
                    />
                    <button className="btn-primary" disabled={!joinCode.trim()} onClick={joinByCode}>
                      پیوستن
                    </button>
                  </div>
                </div>

                <div className="relative py-1 text-center text-xs text-muted">
                  <span className="relative z-10 bg-panel px-3">یا</span>
                  <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
                </div>

                <div className="space-y-2">
                  <label className="label">ایجاد موسسه جدید (شما مدیر می‌شوید)</label>
                  <div className="flex gap-2">
                    <input
                      className="input flex-1"
                      placeholder="نام موسسه"
                      value={newInstituteName}
                      onChange={(e) => setNewInstituteName(e.target.value)}
                    />
                    <button
                      className="btn-ghost"
                      disabled={newInstituteName.trim().length < 3}
                      onClick={createInstitute}
                    >
                      ایجاد
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2 text-sm">
                <Row label="نام موسسه" value={institute.name} />
                <Row label="وضعیت" value={<StatusBadge status={institute.status} />} />
                <Row label="نقش شما" value={institute.isManager ? "مدیر موسسه" : "اپراتور عضو"} />
                <div className="pt-2 text-xs leading-6 text-muted">
                  {institute.isManager
                    ? "مدیریت اعضا و دعوت از بخش «تیم من» انجام می‌شود."
                    : "پول کارهای شما به کیف پول موسسه واریز می‌شود."}
                </div>
              </div>
            )}
          </div>
        )}

        {/* مدارک من (اپراتورها) */}
        {isOperator && <MyDocuments />}
      </div>
    </Shell>
  );
}

function MyDocuments() {
  const [docs, setDocs] = useState<
    { id: number; docType: string; fileUrl: string; fileName: string; note: string }[] | null
  >(null);

  useEffect(() => {
    api
      .get<{ id: number; docType: string; fileUrl: string; fileName: string; note: string }[]>(
        "/api/users/me/documents"
      )
      .then(setDocs)
      .catch(() => setDocs([]));
  }, []);

  if (!docs || docs.length === 0) return null;

  const TYPE_FA: Record<string, string> = {
    ownership: "اجاره‌نامه/سند مالکیت",
    technical: "مدرک فنی/سابقه",
  };

  return (
    <div className="card p-5">
      <h2 className="mb-3 text-sm font-bold">📂 مدارک ثبت‌نام من</h2>
      <div className="space-y-2">
        {docs.map((d) => (
          <a
            key={d.id}
            href={fileUrl(d.fileUrl) ?? "#"}
            target="_blank"
            className="flex items-center justify-between rounded-xl border border-line px-3 py-2 text-sm hover:border-brand/50"
          >
            <span>{TYPE_FA[d.docType] ?? (d.note || d.docType)}</span>
            <span className="truncate text-xs text-muted">{d.fileName}</span>
          </a>
        ))}
      </div>
    </div>
  );
}

function Row({ label, value, ltr }: { label: string; value: React.ReactNode; ltr?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <span className="shrink-0 text-xs text-muted">{label}</span>
      <span className={`text-left text-sm ${ltr ? "dir-ltr" : ""}`} dir={ltr ? "ltr" : undefined}>
        {value}
      </span>
    </div>
  );
}

function RoleBadge({ role }: { role: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    customer: { label: "مشتری", cls: "bg-brand/10 text-brand" },
    operator: { label: "اپراتور", cls: "bg-success/10 text-success" },
    institute_manager: { label: "مدیر موسسه", cls: "bg-success/10 text-success" },
    support: { label: "پشتیبان", cls: "bg-warn/10 text-warn" },
    admin: { label: "مالک", cls: "bg-danger/10 text-danger" },
  };
  const r = map[role] ?? { label: role, cls: "bg-line text-muted" };
  return <span className={`badge ${r.cls}`}>{r.label}</span>;
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    pending: { label: "در انتظار تایید", cls: "bg-warn/10 text-warn" },
    active: { label: "فعال", cls: "bg-success/10 text-success" },
    suspended: { label: "معلوق", cls: "bg-danger/10 text-danger" },
    rejected: { label: "رد شده", cls: "bg-danger/10 text-danger" },
  };
  const s = map[status] ?? { label: status, cls: "bg-line text-muted" };
  return <span className={`badge ${s.cls}`}>{s.label}</span>;
}
