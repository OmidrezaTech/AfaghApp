"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { normalizeSearch } from "@/lib/servicePresentation";
import SupportChat from "@/components/SupportChat";
import Icon from "@/components/Icon";
import { Alert, Empty, Spinner } from "@/components/ui";
import { faDate } from "@/lib/types";
import { useAuth } from "@/lib/store";

interface SupportRequest {
  id: number;
  userId: number;
  userName: string | null;
  userPhone: string | null;
  userRole: string | null;
  title: string;
  status: string;
  lastMessage: string | null;
  lastMessageAt: string | null;
  hasUnread: boolean;
}

interface UserGroup {
  id: number;
  name: string;
  phone: string;
  role: string;
  requests: SupportRequest[];
  latest: string | null;
  unread: number;
}

const ROLE_FA: Record<string, string> = {
  customer: "مشتری",
  operator: "اپراتور",
  institute_manager: "مدیر مؤسسه",
  support: "کارمند",
  admin: "مالک",
};

export default function SupportInbox() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<SupportRequest[] | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => api.get<SupportRequest[]>("/api/support/requests")
    .then((rows) => { setRequests(rows); setError(""); })
    .catch((e) => { setError(e.message); setRequests([]); }), []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    const refresh = () => load();
    window.addEventListener("afagh:support:new-message", refresh);
    window.addEventListener("afagh:support:list", refresh);
    window.addEventListener("afagh:staff:refresh", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("afagh:support:new-message", refresh);
      window.removeEventListener("afagh:support:list", refresh);
      window.removeEventListener("afagh:staff:refresh", refresh);
    };
  }, [load]);

  const groups = useMemo<UserGroup[]>(() => {
    const map = new Map<number, UserGroup>();
    for (const request of requests ?? []) {
      const group = map.get(request.userId) ?? {
        id: request.userId,
        name: request.userName?.trim() || "کاربر بدون نام",
        phone: request.userPhone || "شماره ثبت نشده",
        role: request.userRole || "",
        requests: [],
        latest: null,
        unread: 0,
      };
      group.requests.push(request);
      if (request.hasUnread) group.unread += 1;
      if (request.lastMessageAt && (!group.latest || request.lastMessageAt > group.latest)) {
        group.latest = request.lastMessageAt;
      }
      map.set(request.userId, group);
    }
    const grouped: UserGroup[] = [];
    map.forEach((group) => grouped.push(group));
    return grouped.sort((a, b) => (b.latest ?? "").localeCompare(a.latest ?? ""));
  }, [requests]);

  const filteredUsers = groups.filter((g) =>
    (!unreadOnly || g.unread > 0) && normalizeSearch(`${g.name} ${g.phone} ${g.id}`).includes(normalizeSearch(search)),
  );
  const selectedUser = groups.find((g) => g.id === selectedUserId) ?? null;
  const selectedRequest = requests?.find((r) => r.id === activeId && r.userId === selectedUserId) ?? null;

  if (!requests) return <Spinner />;

  const selectUser = (id: number) => {
    setSelectedUserId(id);
    setActiveId(null);
  };
  const userListVisibility = selectedUserId === null ? "" : "hidden xl:block";
  const requestListVisibility = selectedUserId === null || activeId !== null ? "hidden xl:block" : "";
  const chatVisibility = activeId === null ? "hidden xl:flex" : "";

  return (
    <div className="support-office-workspace space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="page-title">پشتیبانی کاربران</h1>
          <p className="mt-1 text-xs text-muted">کاربر را پیدا کنید، درخواستش را انتخاب کنید و پاسخ دهید.</p>
        </div>
        {user?.role === "admin" && <span className="badge bg-accent/10 text-accent">دسترسی مالک</span>}
      </div>
      {error && <Alert>{error}</Alert>}

      <div className="grid min-h-[calc(100dvh-170px)] min-w-0 gap-3 xl:grid-cols-[230px_270px_minmax(0,1fr)]">
        {/* مرحله اول: شناسایی کاربر */}
        <section className={`${userListVisibility} min-w-0 overflow-hidden rounded-2xl border border-line bg-panel`}>
          <div className="border-b border-line p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold">کاربران</h2>
              <span className="badge">{groups.length.toLocaleString("fa-IR")}</span>
            </div>
            <label className="input flex items-center gap-2 !px-2.5 !py-2">
              <Icon name="search" size={15} className="text-muted" />
              <input className="min-w-0 flex-1 bg-transparent text-xs outline-none" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="نام، شماره یا شناسه" aria-label="جستجوی کاربران" />
            </label>
            <div className="support-inbox-filters" aria-label="فیلتر کاربران پشتیبانی">
              <button type="button" aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>همه</button>
              <button type="button" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>خوانده‌نشده ({groups.filter((g) => g.unread > 0).length.toLocaleString("fa-IR")})</button>
            </div>
          </div>
          <div className="max-h-[calc(100dvh-290px)] overflow-y-auto divide-y divide-line">
            {filteredUsers.length === 0 ? <div className="p-4"><Empty text={groups.length ? (unreadOnly ? "کاربری با پیام خوانده‌نشده و این فیلتر پیدا نشد" : "کاربری با این مشخصات پیدا نشد") : "هنوز کاربری درخواست پشتیبانی ثبت نکرده است"} /></div> : filteredUsers.map((g) => (
              <button key={g.id} type="button" aria-pressed={g.id === selectedUserId} onClick={() => selectUser(g.id)} className={`w-full p-3 text-right transition-colors hover:bg-ink/[.04] ${g.id === selectedUserId ? "bg-ink/[.07]" : ""}`}>
                <span className="flex items-center justify-between gap-2">
                  <b className="truncate text-sm">{g.name}</b>
                  {g.unread > 0 && <span className="badge bg-accent/10 text-accent">{g.unread.toLocaleString("fa-IR")}</span>}
                </span>
                <span className="mt-1 block truncate text-xs text-muted" dir="ltr">{g.phone}</span>
                <span className="mt-1 flex items-center justify-between gap-2 text-[12px] text-muted">
                  <span>{ROLE_FA[g.role] ?? "کاربر"} · شناسه {g.id.toLocaleString("fa-IR")}</span>
                  <span>{g.requests.length.toLocaleString("fa-IR")} درخواست</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* مرحله دوم: درخواست‌های همان کاربر */}
        <section className={`${requestListVisibility} min-w-0 overflow-hidden rounded-2xl border border-line bg-panel`}>
          <div className="border-b border-line p-3">
            <button className="mb-2 flex items-center gap-1 text-xs text-muted xl:hidden" onClick={() => { setSelectedUserId(null); setActiveId(null); }}><Icon name="back" size={14} /> فهرست کاربران</button>
            <h2 className="truncate text-sm font-bold">{selectedUser?.name ?? "درخواست‌ها"}</h2>
            {selectedUser && <p className="mt-1 truncate text-xs text-muted" dir="ltr">{selectedUser.phone}</p>}
          </div>
          {!selectedUser ? <div className="p-4"><Empty text="برای دیدن درخواست‌ها یک کاربر را انتخاب کنید" /></div> : selectedUser.requests.length === 0 ? <div className="p-4"><Empty text="این کاربر درخواستی ندارد" /></div> : (
            <div className="max-h-[calc(100dvh-250px)] overflow-y-auto divide-y divide-line">
              {selectedUser.requests.map((r) => <button key={r.id} type="button" aria-pressed={activeId === r.id} onClick={() => setActiveId(r.id)} className={`w-full p-3 text-right hover:bg-ink/[.04] ${activeId === r.id ? "bg-ink/[.07]" : ""}`}>
                <span className="flex items-center justify-between gap-2"><b className="truncate text-sm">{r.title}</b>{r.hasUnread && <span className="badge bg-accent/10 text-accent">جدید</span>}</span>
                <span className="mt-1 block truncate text-xs text-muted">{r.lastMessage || "بدون پیام"}</span>
                <span className="mt-1 block text-[12px] text-muted">{faDate(r.lastMessageAt)}</span>
              </button>)}
            </div>
          )}
        </section>

        {/* مرحله سوم: گفتگو */}
        <section className={`${chatVisibility} min-w-0 flex-col`}>
          {selectedRequest && selectedUser ? <>
            <button className="btn-ghost mb-2 w-full xl:hidden" onClick={() => setActiveId(null)}><Icon name="back" size={15} /> بازگشت به درخواست‌های {selectedUser.name}</button>
            <SupportChat
              key={selectedRequest.id}
              userSide={false}
              conversationId={selectedRequest.id}
              title={selectedRequest.title}
              headerExtra={<span className="max-w-[45vw] truncate text-[12px] text-muted sm:max-w-[36vw]" title={`${selectedUser.name} · ${selectedUser.phone} · شناسه ${selectedUser.id}`}>{selectedUser.name} · {selectedUser.phone} · #{selectedUser.id}</span>}
              requestMode
            />
          </> : <div className="card hidden h-full min-h-[360px] items-center justify-center text-center text-muted xl:flex"><div><Icon name="chat" size={34} className="mx-auto mb-3 opacity-50" /><p>{selectedUser ? "یک درخواست را انتخاب کنید تا گفتگو باز شود" : "ابتدا کاربر را انتخاب کنید"}</p></div></div>}
        </section>
      </div>
    </div>
  );
}
