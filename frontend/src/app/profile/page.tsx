"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { useAuth } from "@/lib/store";
import Shell from "@/components/Shell";
import Dialog from "@/components/Dialog";
import WorkspaceMenu from "@/components/WorkspaceMenu";
import { workspaceNavigation } from "@/lib/workspaceNavigation";
import BrowserAppControls from "@/components/BrowserAppControls";
import ThemeToggle from "@/components/ThemeToggle";
import OperatorStats from "@/components/OperatorStats";
import { Alert, Spinner, Stars, ErrorState } from "@/components/ui";
import Icon from "@/components/Icon";
import PageHeading from "@/components/PageHeading";
import JalaliDatePicker from "@/components/JalaliDatePicker";
import { money } from "@/lib/types";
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
  managerName?: string | null;
  managerPhone?: string | null;
  payType?: string;
  commissionPercent?: number | null;
  fixedSalary?: number | null;
  benefits?: string;
  workingHours?: string;
  legalTerms?: string;
  durationMonths?: number | null;
  trialDays?: number | null;
  monthlyLeaveDays?: number | null;
}

export default function ProfilePage() {
  const { user, setUser, logout } = useAuth();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [professionalOpen, setProfessionalOpen] = useState(false);
  const [account, setAccount] = useState<User | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [profileRetry, setProfileRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  // فرم
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [address, setAddress] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [sheba, setSheba] = useState("");
  const [nationalId, setNationalId] = useState("");

  // موسسه
  const [institute, setInstitute] = useState<InstituteInfo | null | undefined>(
    undefined,
  );
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [joinCode, setJoinCode] = useState("");
  // فرم تاسیس موسسه
  const [showInstForm, setShowInstForm] = useState(false);
  const [instName, setInstName] = useState("");
  const [instFounded, setInstFounded] = useState("");
  const [owners, setOwners] = useState<string[]>([]);
  const [ownerInput, setOwnerInput] = useState("");
  const [soloOwner, setSoloOwner] = useState(true);
  const [instCapacity, setInstCapacity] = useState("");
  const [instDesc, setInstDesc] = useState("");
  const [ownershipFile, setOwnershipFile] = useState<File | null>(null);
  const [licenseFile, setLicenseFile] = useState<File | null>(null);

  // فرم فقط با تغییر «هویت کاربر» مقداردهی اولیه می‌شود تا موقع تایپ پرش نکند
  useEffect(() => {
    if (!user) return;
    let alive = true;
    setProfileLoading(true);
    setProfileError("");
    setFullName(user.fullName ?? "");
    setSheba(user.sheba ?? "");
    setNationalId(user.nationalId ?? "");
    api
      .get<User>("/api/users/me")
      .then((u) => {
        if (!alive) return;
        setAccount(u);
        setFullName(u.fullName ?? "");
        setEmail(u.email ?? "");
        setBirthDate(u.birthDate ?? "");
        setAddress(u.address ?? "");
        setPostalCode(u.postalCode ?? "");
        setSheba(u.sheba ?? "");
        setNationalId(u.nationalId ?? "");
      })
      .catch((event) => {
        if (alive) setProfileError(event.message || "اطلاعات حساب دریافت نشد.");
      })
      .finally(() => {
        if (alive) setProfileLoading(false);
      });

    api
      .get<InstituteInfo | null>("/api/users/my-institute")
      .then(setInstitute)
      .catch(() => setInstitute(null));
    api
      .get<PendingInvite[]>("/api/users/institute/invites")
      .then(setInvites)
      .catch(() => {});
    // دعوت زنده موسسه → لیست دعوت‌ها بدون رفرش بروز شود
    const onInvited = () => {
      api
        .get<PendingInvite[]>("/api/users/institute/invites")
        .then(setInvites)
        .catch(() => {});
    };
    window.addEventListener("afagh:institute:invited", onInvited);
    return () => {
      alive = false;
      window.removeEventListener("afagh:institute:invited", onInvited);
    };
    // فقط با تغییر شناسه کاربر مقداردهی مجدد شود؛ وابستگی به آبجکت user باعث پرش فرم می‌شد
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, profileRetry]);

  const save = async () => {
    if (saving || profileLoading || profileError) return;
    setSaving(true);
    setError("");
    setOk("");
    try {
      const updated = await api.patch<User>("/api/users/me", {
        fullName,
        email,
        birthDate,
        address,
        postalCode,
        // شبا/کد ملی قفل‌شده را دست‌نخورده می‌فرستیم (بک‌اند تغییری قبول نمی‌کند)
        sheba,
        nationalId,
      });
      setUser({ ...user!, ...updated });
      setAccount(updated);
      setEditing(false);
      setDetailsOpen(false);
      setOk("پروفایل ذخیره شد");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const uploadAvatar = async (f: File) => {
    if (avatarBusy) return;
    setAvatarBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", f);
      const r = await api.postForm<{ fileUrl: string }>(
        "/api/users/me/avatar",
        form,
      );
      setUser({ ...user!, avatarUrl: r.fileUrl } as User);
      setOk("عکس پروفایل بروزرسانی شد");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setAvatarBusy(false);
    }
  };

  const joinByCode = async () => {
    setError("");
    setOk("");
    try {
      const r = await api.post<{ instituteName: string }>(
        "/api/users/institute/join",
        { code: joinCode },
      );
      setOk(`به موسسه «${r.instituteName}» پیوستید`);
      setJoinCode("");
      api
        .get<InstituteInfo | null>("/api/users/my-institute")
        .then(setInstitute);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const createInstitute = async () => {
    setError("");
    setOk("");
    if (
      !instName.trim() ||
      !instFounded.trim() ||
      owners.length === 0 ||
      !instCapacity ||
      !ownershipFile ||
      !licenseFile
    ) {
      setError(
        "تمام فیلدها و مدارک (سند مالکیت/اجاره‌نامه و جواز کسب) اجباری هستند",
      );
      return;
    }
    try {
      const fd = new FormData();
      fd.append("name", instName.trim());
      fd.append("foundedAt", instFounded.trim());
      fd.append(
        "owners",
        JSON.stringify(soloOwner ? owners.slice(0, 1) : owners),
      );
      fd.append("capacity", String(parseInt(instCapacity, 10) || 1));
      fd.append("description", instDesc.trim());
      fd.append("ownershipDoc", ownershipFile);
      fd.append("licenseDoc", licenseFile);
      await api.postForm("/api/users/institute", fd);
      setOk("موسسه با مدارک ثبت شد و در انتظار تایید ادمین است");
      setShowInstForm(false);
      api
        .get<InstituteInfo | null>("/api/users/my-institute")
        .then(setInstitute);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const respondInvite = async (inviteId: number, accept: boolean) => {
    setError("");
    setOk("");
    try {
      const r = await api.post<{ accepted: boolean; instituteName?: string }>(
        `/api/users/institute/invites/${inviteId}/respond?accept=${accept}`,
        {},
      );
      setOk(
        r.accepted
          ? `به موسسه «${r.instituteName}» پیوستید`
          : "دعوت‌نامه رد شد",
      );
      api.get<PendingInvite[]>("/api/users/institute/invites").then(setInvites);
      api
        .get<InstituteInfo | null>("/api/users/my-institute")
        .then(setInstitute);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const signOut = async () => {
    try {
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          await api.del("/api/notifications/push-subscriptions", {
            endpoint: subscription.endpoint,
          });
          await subscription.unsubscribe();
        }
      }
    } catch {
      // خروج حتی در صورت خطای پاک‌کردن اعلان هم انجام شود.
    }
    logout();
    router.replace("/login");
  };

  if (!user)
    return (
      <Shell>
        <Spinner label="در حال آماده‌سازی حساب..." />
      </Shell>
    );

  const isOperator =
    user.role === "operator" || user.role === "institute_manager";
  const resetForm = () => {
    const saved = account || user;
    setFullName(saved.fullName || "");
    setEmail(saved.email || "");
    setBirthDate(saved.birthDate || "");
    setAddress(saved.address || "");
    setPostalCode(saved.postalCode || "");
    setSheba(saved.sheba || "");
    setNationalId(saved.nationalId || "");
  };
  const openDetails = (edit = false) => {
    resetForm();
    setEditing(edit);
    setDetailsOpen(true);
  };
  const nav = workspaceNavigation(user);

  return (
    <Shell>
      <div className="account-hub">
        <PageHeading icon="user">پروفایل من</PageHeading>
        {ok && <Alert tone="success">{ok}</Alert>}
        {error && !detailsOpen && <Alert>{error}</Alert>}
        <section className="account-identity" aria-label="اطلاعات حساب">
          <label
            className={`account-avatar ${avatarBusy ? "is-uploading" : ""}`}
            title="تغییر عکس پروفایل"
          >
            {user.avatarUrl ? (
              <Image
                src={fileUrl(user.avatarUrl)!}
                alt="عکس پروفایل"
                width={80}
                height={80}
              />
            ) : (
              <span>{user.fullName?.trim().charAt(0) || "آ"}</span>
            )}
            <i aria-hidden="true">
              <Icon name={avatarBusy ? "clock" : "pencil"} size={15} />
            </i>
            <span className="sr-only">تغییر عکس پروفایل</span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={avatarBusy}
              onChange={(event) => {
                if (event.target.files?.[0])
                  void uploadAvatar(event.target.files[0]);
                event.target.value = "";
              }}
            />
          </label>
          <div className="account-identity-copy">
            <h2>{user.fullName || "همراه آفاق"}</h2>
            <p dir="ltr">{user.phone}</p>
            <div>
              <RoleBadge role={user.role} />
              <StatusBadge status={user.status} />
              {isOperator && <Stars value={user.avgRating} size="text-xs" />}
            </div>
          </div>
          <button
            type="button"
            className="account-edit-button"
            disabled={profileLoading}
            onClick={() => openDetails(true)}
          >
            <Icon name="pencil" size={17} />
            ویرایش پروفایل
          </button>
        </section>
        {user.profileComplete === false && (
          <button
            type="button"
            className="account-completion"
            onClick={() => openDetails(true)}
          >
            <span>
              <Icon name="badge" size={23} />
            </span>
            <div>
              <strong>یک قدم تا تکمیل حساب</strong>
              <small>
                نام، کد ملی{isOperator ? " و شبا" : ""} را برای شروع کار کامل
                کنید.
              </small>
            </div>
            <Icon name="forward" size={18} />
          </button>
        )}
        <nav className="account-hub-shortcuts" aria-label="میان‌برهای پروفایل">
          <a href="#account-sections">
            <Icon name="dashboard" size={18} />
            بخش‌های من
          </a>
          <a href="#account-preferences">
            <Icon name="gear" size={18} />
            تنظیمات حساب
          </a>
        </nav>
        <div className="account-hub-grid">
          <section id="account-sections" className="account-navigation-card">
            <header>
              <span>
                <Icon name="dashboard" size={20} />
              </span>
              <div>
                <h2>بخش‌های من</h2>
                <p>مسیر کوتاه به کارها و خدمات شما</p>
              </div>
            </header>
            <WorkspaceMenu entries={nav} />
          </section>
          <div className="account-settings-stack">
            <section id="account-preferences" className="account-settings-card">
              <header>
                <span>
                  <Icon name="gear" size={20} />
                </span>
                <div>
                  <h2>حساب و تنظیمات</h2>
                  <p>به سلیقهٔ شما، برای کارهای شما</p>
                </div>
              </header>
              <button
                type="button"
                className="account-setting-row"
                onClick={() => openDetails()}
              >
                <span>
                  <Icon name="user" size={21} />
                </span>
                <div>
                  <strong>مشخصات شخصی</strong>
                  <small>اطلاعات تماس و مشخصات هویتی</small>
                </div>
                <Icon name="forward" size={16} />
              </button>
              <div className="account-setting-row">
                <span>
                  <Icon name="sun" size={21} />
                </span>
                <div>
                  <strong>ظاهر برنامه</strong>
                  <small>حالت روشن، تیره یا هماهنگ با دستگاه</small>
                </div>
                <ThemeToggle compact />
              </div>
              <details className="account-browser-options">
                <summary className="account-setting-row">
                  <span>
                    <Icon name="bell" size={21} />
                  </span>
                  <div>
                    <strong>اعلان‌ها و نصب برنامه</strong>
                    <small>آفاق را همیشه در دسترس داشته باشید</small>
                  </div>
                  <Icon name="down" size={16} />
                </summary>
                <div>
                  <BrowserAppControls showLabels />
                </div>
              </details>
              {isOperator && (
                <a
                  href="#profile-professional"
                  className="account-setting-row"
                  onClick={() => setProfessionalOpen(true)}
                >
                  <span>
                    <Icon name="building" size={21} />
                  </span>
                  <div>
                    <strong>مؤسسه و عملکرد</strong>
                    <small>
                      {invites.length
                        ? `${invites.length.toLocaleString("fa-IR")} دعوت‌نامه در انتظار شماست`
                        : "همکاری، مدارک و آمار فعالیت"}
                    </small>
                  </div>
                  <Icon name="forward" size={16} />
                </a>
              )}
              <Link href="/" className="account-setting-row">
                <span>
                  <Icon name="arrow" size={21} />
                </span>
                <div>
                  <strong>وب‌سایت آفاق</strong>
                  <small>خدمات، تعرفه‌ها و راهنمای استفاده</small>
                </div>
                <Icon name="forward" size={16} />
              </Link>
            </section>
            <Link href="/support-center" className="account-help-card">
              <span>
                <Icon name="headset" size={25} />
              </span>
              <div>
                <strong>کنار شما هستیم</strong>
                <small>سؤالی دارید؟ با پشتیبانی گفتگو کنید.</small>
              </div>
              <Icon name="forward" size={18} />
            </Link>
            <button
              type="button"
              className="account-signout"
              onClick={() => void signOut()}
            >
              <Icon name="logout" size={19} />
              <span>خروج از حساب کاربری</span>
            </button>
          </div>
        </div>
        {isOperator && (
          <details
            id="profile-professional"
            className="account-professional"
            open={professionalOpen}
            onToggle={(event) => setProfessionalOpen(event.currentTarget.open)}
          >
            <summary>
              <span>
                <Icon name="briefcase" size={22} />
              </span>
              <div>
                <strong>مؤسسه و عملکرد حرفه‌ای</strong>
                <small>وضعیت همکاری، مدارک و آمار فعالیت شما</small>
              </div>
              <Icon name="down" size={18} />
            </summary>
            {professionalOpen && (
              <div className="account-professional-content">
                {" "}
                {/* بخش موسسه - فقط برای اپراتور/مدیر موسسه */}
                {isOperator && (
                  <div className="profile-institute-card card space-y-4 p-5">
                    <h2 className="text-sm font-bold">موسسه</h2>

                    {institute === undefined ? (
                      <Spinner />
                    ) : institute === null ? (
                      <div className="space-y-4">
                        {invites.length > 0 && (
                          <div className="space-y-2">
                            <div className="text-xs text-muted">
                              دعوت‌نامه‌های در انتظار پاسخ شما:
                            </div>
                            {invites.map((inv) => (
                              <div
                                key={inv.id}
                                className="space-y-3 rounded-xl border border-brand/40 bg-accent/5 p-4"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <div className="text-sm font-semibold">
                                      پیشنهاد همکاری از موسسه «
                                      {inv.instituteName}»
                                    </div>
                                    {inv.managerName && (
                                      <div className="text-xs text-muted">
                                        مدیر: {inv.managerName}{" "}
                                        <span dir="ltr">
                                          ({inv.managerPhone})
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                  <span className="badge bg-accent/10 text-accent">
                                    در انتظار پاسخ شما
                                  </span>
                                </div>

                                {/* شرایط قرارداد */}
                                <div className="grid gap-x-4 gap-y-1.5 rounded-xl bg-panel2 p-3 text-xs sm:grid-cols-2">
                                  <div className="flex justify-between gap-2 border-b border-line/40 py-1">
                                    <span className="text-muted">
                                      نوع همکاری
                                    </span>
                                    <span className="font-bold">
                                      {inv.payType === "commission"
                                        ? `کارمزد ${inv.commissionPercent ?? "—"}٪ از هر کار`
                                        : `حقوق ثابت ${inv.fixedSalary ? money(inv.fixedSalary) + " تومان" : "—"}`}
                                    </span>
                                  </div>
                                  <div className="flex justify-between gap-2 border-b border-line/40 py-1">
                                    <span className="text-muted">
                                      ساعت کاری موسسه
                                    </span>
                                    <span className="font-bold">
                                      {inv.workingHours || "—"}
                                    </span>
                                  </div>
                                  {inv.durationMonths != null && (
                                    <div className="flex justify-between gap-2 border-b border-line/40 py-1">
                                      <span className="text-muted">
                                        مدت قرارداد
                                      </span>
                                      <span className="font-bold">
                                        {inv.durationMonths.toLocaleString(
                                          "fa-IR",
                                        )}{" "}
                                        ماه
                                      </span>
                                    </div>
                                  )}
                                  {inv.trialDays != null && (
                                    <div className="flex justify-between gap-2 border-b border-line/40 py-1">
                                      <span className="text-muted">
                                        دوره آزمایشی
                                      </span>
                                      <span className="font-bold">
                                        {inv.trialDays.toLocaleString("fa-IR")}{" "}
                                        روز
                                      </span>
                                    </div>
                                  )}
                                  {inv.monthlyLeaveDays != null && (
                                    <div className="flex justify-between gap-2 border-b border-line/40 py-1">
                                      <span className="text-muted">
                                        مرخصی ماهانه
                                      </span>
                                      <span className="font-bold">
                                        {inv.monthlyLeaveDays.toLocaleString(
                                          "fa-IR",
                                        )}{" "}
                                        روز
                                      </span>
                                    </div>
                                  )}
                                  {inv.benefits && (
                                    <div className="flex justify-between gap-2 border-b border-line/40 py-1">
                                      <span className="text-muted">مزایا</span>
                                      <span className="text-left font-bold">
                                        {inv.benefits}
                                      </span>
                                    </div>
                                  )}
                                </div>

                                {inv.legalTerms && (
                                  <details className="text-xs">
                                    <summary className="cursor-pointer text-muted hover:text-ink">
                                      مواد قانونی قرارداد (قانون کار)
                                    </summary>
                                    <p className="mt-2 whitespace-pre-wrap rounded-xl bg-panel2 p-3 leading-6 text-muted">
                                      {inv.legalTerms}
                                    </p>
                                  </details>
                                )}

                                <div className="flex gap-2">
                                  <button
                                    className="btn-primary flex-1 !py-2 text-xs"
                                    onClick={() => respondInvite(inv.id, true)}
                                  >
                                    <Icon name="check" size={14} />
                                    می‌پذیرم و قرارداد فعال می‌شود
                                  </button>
                                  <button
                                    className="btn-ghost !py-2 text-xs"
                                    onClick={() => respondInvite(inv.id, false)}
                                  >
                                    رد پیشنهاد
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="space-y-2">
                          <label className="label">پیوستن با کد دعوت</label>
                          <div className="flex gap-2">
                            <input
                              aria-label="کد عضویت مؤسسه"
                              className="input flex-1"
                              dir="ltr"
                              placeholder="کد دعوت"
                              value={joinCode}
                              onChange={(e) => setJoinCode(e.target.value)}
                            />
                            <button
                              className="btn-primary"
                              disabled={!joinCode.trim()}
                              onClick={joinByCode}
                            >
                              پیوستن
                            </button>
                          </div>
                        </div>

                        <div className="relative py-1 text-center text-xs text-muted">
                          <span className="relative z-10 bg-panel px-3">
                            یا
                          </span>
                          <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
                        </div>

                        {!showInstForm ? (
                          <button
                            className="btn-ghost w-full"
                            onClick={() => setShowInstForm(true)}
                          >
                            <Icon name="plus" size={16} />
                            تاسیس موسسه جدید (شما مدیر می‌شوید)
                          </button>
                        ) : (
                          <div className="space-y-3 rounded-xl border border-line p-4">
                            <div className="text-xs font-bold text-accent">
                              فرم تاسیس موسسه — همه فیلدها و مدارک اجباری است
                            </div>
                            <div>
                              <label className="field">
                                <span className="label">نام موسسه *</span>
                                <input
                                  className="input"
                                  value={instName}
                                  onChange={(e) => setInstName(e.target.value)}
                                />
                              </label>
                            </div>
                            <div>
                              <label className="label">
                                تاریخ تاسیس (شمسی) *
                              </label>
                              <JalaliDatePicker
                                value={instFounded}
                                onChange={setInstFounded}
                                placeholder="انتخاب تاریخ تاسیس"
                                clearable
                              />
                            </div>
                            <div className="space-y-2">
                              <label className="label">اسامی مالکیت *</label>
                              <div className="flex gap-2 text-xs">
                                <label className="flex cursor-pointer items-center gap-1">
                                  <input
                                    type="radio"
                                    checked={soloOwner}
                                    onChange={() => setSoloOwner(true)}
                                  />{" "}
                                  انفرادی (یک مالک)
                                </label>
                                <label className="flex cursor-pointer items-center gap-1">
                                  <input
                                    type="radio"
                                    checked={!soloOwner}
                                    onChange={() => setSoloOwner(false)}
                                  />{" "}
                                  شرکتی (چند مالک)
                                </label>
                              </div>
                              {soloOwner ? (
                                <input
                                  aria-label="شناسه یا موبایل مالک"
                                  className="input"
                                  placeholder="نام مالک"
                                  value={ownerInput}
                                  onChange={(e) => {
                                    setOwnerInput(e.target.value);
                                    setOwners(
                                      e.target.value.trim()
                                        ? [e.target.value.trim()]
                                        : [],
                                    );
                                  }}
                                />
                              ) : (
                                <div className="space-y-2">
                                  <div className="flex gap-2">
                                    <input
                                      aria-label="شناسه یا موبایل مالک"
                                      className="input flex-1"
                                      placeholder="نام مالک و Enter"
                                      value={ownerInput}
                                      onChange={(e) =>
                                        setOwnerInput(e.target.value)
                                      }
                                      onKeyDown={(e) => {
                                        if (
                                          e.key === "Enter" &&
                                          ownerInput.trim()
                                        ) {
                                          e.preventDefault();
                                          setOwners((p) =>
                                            p.includes(ownerInput.trim())
                                              ? p
                                              : [...p, ownerInput.trim()],
                                          );
                                          setOwnerInput("");
                                        }
                                      }}
                                    />
                                  </div>
                                  {owners.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5">
                                      {owners.map((o) => (
                                        <span
                                          key={o}
                                          className="badge bg-accent/10 text-accent"
                                        >
                                          {o}
                                          <button
                                            className="text-danger"
                                            onClick={() =>
                                              setOwners((p) =>
                                                p.filter((x) => x !== o),
                                              )
                                            }
                                          >
                                            <Icon name="x" size={11} />
                                          </button>
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                            <div>
                              <label className="field">
                                <span className="label">
                                  تعداد اپراتوری که می‌توانید پشتیبانی کنید *
                                </span>
                                <input
                                  className="input"
                                  dir="ltr"
                                  type="number"
                                  min={1}
                                  value={instCapacity}
                                  onChange={(e) =>
                                    setInstCapacity(e.target.value)
                                  }
                                />
                              </label>
                            </div>
                            <div>
                              <label className="field">
                                <span className="label">
                                  توضیحات تکمیلی معرفی موسسه
                                </span>
                                <textarea
                                  className="input min-h-[80px]"
                                  value={instDesc}
                                  onChange={(e) => setInstDesc(e.target.value)}
                                />
                              </label>
                            </div>
                            <div>
                              <label className="label">
                                فایل سند مالکیت / اجاره‌نامه *
                              </label>
                              <label className="btn-ghost w-full cursor-pointer">
                                <Icon name="clip" size={16} />
                                {ownershipFile
                                  ? ownershipFile.name
                                  : "انتخاب فایل"}
                                <input
                                  type="file"
                                  className="sr-only"
                                  accept="image/*,.pdf"
                                  onChange={(e) =>
                                    setOwnershipFile(
                                      e.target.files?.[0] ?? null,
                                    )
                                  }
                                />
                              </label>
                            </div>
                            <div>
                              <label className="label">فایل جواز کسب *</label>
                              <label className="btn-ghost w-full cursor-pointer">
                                <Icon name="clip" size={16} />
                                {licenseFile ? licenseFile.name : "انتخاب فایل"}
                                <input
                                  type="file"
                                  className="sr-only"
                                  accept="image/*,.pdf"
                                  onChange={(e) =>
                                    setLicenseFile(e.target.files?.[0] ?? null)
                                  }
                                />
                              </label>
                            </div>
                            <div className="flex gap-2">
                              <button
                                className="btn-primary flex-1"
                                onClick={createInstitute}
                              >
                                ثبت موسسه
                              </button>
                              <button
                                className="btn-ghost"
                                onClick={() => setShowInstForm(false)}
                              >
                                انصراف
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2 text-sm">
                        <Row label="نام موسسه" value={institute.name} />
                        <Row
                          label="وضعیت"
                          value={<StatusBadge status={institute.status} />}
                        />
                        <Row
                          label="نقش شما"
                          value={
                            institute.isManager ? "مدیر موسسه" : "اپراتور عضو"
                          }
                        />
                        <div className="pt-2 text-xs leading-6 text-muted">
                          {institute.isManager
                            ? "مدیریت اعضا و دعوت از بخش «تیم من» انجام می‌شود."
                            : "پول کارهای شما به کیف پول موسسه واریز می‌شود."}
                        </div>
                      </div>
                    )}
                  </div>
                )}
                {isOperator && (
                  <div className="profile-performance-stack">
                    <div className="profile-stats-card card space-y-4 p-5">
                      <h2 className="flex items-center gap-2 text-sm font-bold">
                        <Icon
                          name="dashboard"
                          size={16}
                          className="text-accent"
                        />
                        نمودار عملکرد من
                      </h2>
                      <OperatorStats
                        endpoint="/api/users/me/stats"
                        showRangeControls
                      />
                    </div>
                    <MyDocuments />
                  </div>
                )}
              </div>
            )}
          </details>
        )}
        <p className="account-footer-note">آفاق‌اپ · همراه کارهای اداری شما</p>
        <Dialog
          open={detailsOpen}
          onClose={() => {
            if (!saving) setDetailsOpen(false);
          }}
          title="اطلاعات شخصی"
          drawer
          className="account-personal-sheet"
        >
          <div className="account-personal-scroll nav-scroll">
            {profileLoading ? (
              <Spinner label="در حال دریافت اطلاعات حساب..." />
            ) : profileError ? (
              <ErrorState
                message={profileError}
                onRetry={() => setProfileRetry((value) => value + 1)}
              />
            ) : (
              <>
                {error && <Alert>{error}</Alert>} {/* اطلاعات جزئی */}
                <div
                  id="profile-info"
                  className="profile-section-card profile-personal-card card scroll-mt-24 p-5"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="profile-personal-title text-sm font-bold">
                      مشخصات شخصی
                    </h2>
                    <button
                      className="text-sm text-accent"
                      disabled={saving || profileLoading || !!profileError}
                      onClick={() => {
                        if (editing) resetForm();
                        setEditing(!editing);
                      }}
                    >
                      {editing ? "انصراف" : "ویرایش"}
                    </button>
                  </div>

                  {editing ? (
                    <form
                      className="profile-personal-fields space-y-3"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void save();
                      }}
                    >
                      <div>
                        <label className="field">
                          <span className="label">نام و نام خانوادگی</span>
                          <input
                            className="input"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                          />
                        </label>
                      </div>
                      <div>
                        <label className="field">
                          <span className="label">
                            کد ملی{" "}
                            {(account || user).nationalId
                              ? "(قفل‌شده)"
                              : "* اجباری برای شروع کار"}
                          </span>
                          <input
                            className="input"
                            dir="ltr"
                            inputMode="numeric"
                            maxLength={10}
                            placeholder="۱۰ رقم بدون خط تیره"
                            value={nationalId}
                            disabled={!!(account || user).nationalId}
                            onChange={(e) =>
                              setNationalId(
                                e.target.value.replace(/[^\d]/g, ""),
                              )
                            }
                          />
                        </label>
                        {(account || user).nationalId && (
                          <p className="mt-1 text-[13px] text-muted">
                            کد ملی پس از ثبت قابل تغییر نیست؛ برای اصلاح با
                            پشتیبانی تماس بگیرید.
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="field">
                          <span className="label">ایمیل</span>
                          <input
                            className="input"
                            dir="ltr"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                          />
                        </label>
                      </div>
                      <div>
                        <label className="label">تاریخ تولد (شمسی)</label>
                        <JalaliDatePicker
                          value={birthDate}
                          onChange={setBirthDate}
                          placeholder="انتخاب تاریخ تولد"
                          clearable
                        />
                      </div>
                      <div>
                        <label className="field">
                          <span className="label">آدرس</span>
                          <textarea
                            className="input min-h-[70px]"
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                          />
                        </label>
                      </div>
                      <div>
                        <label className="field">
                          <span className="label">کد پستی</span>
                          <input
                            className="input"
                            dir="ltr"
                            value={postalCode}
                            onChange={(e) => setPostalCode(e.target.value)}
                          />
                        </label>
                      </div>
                      {isOperator && (
                        <div>
                          <label className="field">
                            <span className="label">
                              شماره شبا (برای تسویه){" "}
                              {(account || user).sheba
                                ? "(قفل‌شده)"
                                : "* اجباری برای دریافت کار"}
                            </span>
                            <input
                              className="input"
                              dir="ltr"
                              placeholder="IR..."
                              value={sheba}
                              disabled={!!(account || user).sheba}
                              onChange={(e) => setSheba(e.target.value)}
                            />
                          </label>
                          {(account || user).sheba && (
                            <p className="mt-1 text-[13px] text-muted">
                              شبا پس از ثبت قابل تغییر نیست؛ برای اصلاح با
                              پشتیبانی تماس بگیرید.
                            </p>
                          )}
                        </div>
                      )}
                      <button
                        type="submit"
                        className="btn-primary w-full"
                        disabled={saving}
                      >
                        {saving ? "در حال ذخیره..." : "ذخیره تغییرات"}
                      </button>
                    </form>
                  ) : (
                    <div className="profile-personal-fields space-y-2 text-sm">
                      <Row
                        label="شماره همراه (نام کاربری)"
                        value={(account || user).phone}
                        ltr
                      />
                      <Row
                        label="سطح دسترسی"
                        value={<RoleBadge role={user.role} />}
                      />
                      <Row
                        label="کد ملی"
                        value={
                          (account || user).nationalId
                            ? `${(account || user).nationalId} `
                            : "— (هنوز ثبت نشده)"
                        }
                        ltr
                      />
                      <Row
                        label="ایمیل"
                        value={(account || user).email ?? "—"}
                      />
                      <Row
                        label="تاریخ تولد"
                        value={(account || user).birthDate ?? "—"}
                      />
                      <Row
                        label="آدرس"
                        value={(account || user).address ?? "—"}
                      />
                      <Row
                        label="کد پستی"
                        value={(account || user).postalCode ?? "—"}
                      />
                      {isOperator && (
                        <Row
                          label="شماره شبا"
                          value={
                            (account || user).sheba
                              ? `${(account || user).sheba} `
                              : "— (هنوز ثبت نشده)"
                          }
                          ltr
                        />
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </Dialog>
      </div>
    </Shell>
  );
}

function MyDocuments() {
  const [docs, setDocs] = useState<
    | {
        id: number;
        docType: string;
        fileUrl: string;
        fileName: string;
        note: string;
      }[]
    | null
  >(null);

  useEffect(() => {
    api
      .get<
        {
          id: number;
          docType: string;
          fileUrl: string;
          fileName: string;
          note: string;
        }[]
      >("/api/users/me/documents")
      .then(setDocs)
      .catch(() => setDocs([]));
  }, []);

  if (!docs || docs.length === 0) return null;

  const TYPE_FA: Record<string, string> = {
    ownership: "اجاره‌نامه/سند مالکیت",
    technical: "مدرک فنی/سابقه",
  };

  return (
    <div className="profile-documents-card card p-5">
      <h2 className="mb-3 text-sm font-bold">مدارک ثبت‌نام من</h2>
      <div className="space-y-2">
        {docs.map((d) => (
          <a
            key={d.id}
            href={fileUrl(d.fileUrl) ?? "#"}
            target="_blank"
            rel="noreferrer"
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

function Row({
  label,
  value,
  ltr,
}: {
  label: string;
  value: React.ReactNode;
  ltr?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <span className="shrink-0 text-xs text-muted">{label}</span>
      <span
        className={`text-left text-sm ${ltr ? "dir-ltr" : ""}`}
        dir={ltr ? "ltr" : undefined}
      >
        {value}
      </span>
    </div>
  );
}

function RoleBadge({ role }: { role: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    customer: { label: "مشتری", cls: "bg-accent/10 text-accent" },
    operator: { label: "اپراتور", cls: "bg-success/10 text-success" },
    institute_manager: {
      label: "مدیر موسسه",
      cls: "bg-success/10 text-success",
    },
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
