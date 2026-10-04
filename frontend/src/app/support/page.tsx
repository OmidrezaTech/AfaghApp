"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import SupportChat from "@/components/SupportChat";
import { Alert, Empty, Spinner } from "@/components/ui";
import { useAuth } from "@/lib/store";
import { faDate } from "@/lib/types";

interface Conv {
  id: number;
  userId: number;
  userName: string | null;
  userPhone: string | null;
  userRole: string | null;
  status: string;
  lastMessage: string | null;
  lastMessageAt: string | null;
  hasUnread: boolean;
}

const ROLE_FA: Record<string, string> = {
  customer: "مشتری",
  operator: "اپراتور",
  institute_manager: "مدیر موسسه",
  support: "پشتیبان",
  admin: "مالک",
};

/** چت پشتیبانی - سمت تیم (پشتیبان/مالک): لیست گفتگوها + چت انتخاب‌شده */
export default function SupportInbox() {
  const { user } = useAuth();
  const [convs, setConvs] = useState<Conv[] | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const isMobileListHidden = activeId !== null;

  const load = () =>
    api
      .get<Conv[]>("/api/support/conversations")
      .then(setConvs)
      .catch((e) => {
        setError(e.message);
        setConvs([]);
      });

  useEffect(() => {
    load();
    const t = setInterval(load, 60000); // فقط پشتیبانِ قطع‌شده از سوکت؛ رفرش اصلی event-driven است
    // real-time: پیام/گفتگوی جدید → رفرش فوری لیست
    const onRefresh = () => load();
    window.addEventListener("afagh:support:new-message", onRefresh);
    window.addEventListener("afagh:support:list", onRefresh);
    window.addEventListener("afagh:staff:refresh", onRefresh);
    return () => {
      clearInterval(t);
      window.removeEventListener("afagh:support:new-message", onRefresh);
      window.removeEventListener("afagh:support:list", onRefresh);
      window.removeEventListener("afagh:staff:refresh", onRefresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (
      convs &&
      activeId === null &&
      convs.length > 0 &&
      window.innerWidth >= 768
    ) {
      setActiveId(convs[0].id);
    }
  }, [convs, activeId]);

  if (!convs) return <Spinner />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title ">گفتگوهای پشتیبانی</h1>
        {user?.role === "admin" && (
          <span className="badge bg-accent/10 text-accent">
            دسترسی کامل مالک
          </span>
        )}
      </div>

      {error && <Alert>{error}</Alert>}

      <div className="grid gap-4 md:grid-cols-[300px_1fr]">
        {/* لیست گفتگوها */}
        <div className={`${isMobileListHidden ? "hidden md:block" : ""}`}>
          {convs.length === 0 ? (
            <Empty text="هنوز گفتگویی باز نشده" />
          ) : (
            <div className="card divide-y divide-line overflow-hidden">
              {convs.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setActiveId(c.id)}
                  className={`block w-full p-3 text-right transition-colors hover:bg-ink/[0.04] ${
                    activeId === c.id ? "bg-ink/10" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-sm font-bold">
                      {c.hasUnread && (
                        <span className="h-2 w-2 rounded-full bg-brand" />
                      )}
                      {c.userName || "کاربر"}
                    </span>
                    <span className="text-[10px] text-muted">
                      {ROLE_FA[c.userRole ?? ""] ?? ""} ·{" "}
                      {faDate(c.lastMessageAt)}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-xs text-muted" dir="ltr">
                    {c.userPhone}
                  </div>
                  {c.lastMessage && (
                    <div className="mt-1 truncate text-xs text-muted">
                      {c.lastMessage}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* چت */}
        <div className={`${activeId === null ? "hidden md:block" : ""}`}>
          {activeId === null ? (
            <Empty text="یک گفتگو را انتخاب کنید" />
          ) : (
            <>
              <button
                className="btn-ghost mb-2 w-full md:hidden"
                onClick={() => setActiveId(null)}
              >
                → بازگشت به لیست
              </button>
              <SupportChat
                key={activeId}
                userSide={false}
                conversationId={activeId}
                title={`گفتگو با ${convs.find((c) => c.id === activeId)?.userName ?? "کاربر"}`}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
