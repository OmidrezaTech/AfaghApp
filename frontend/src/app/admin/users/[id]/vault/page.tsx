"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { Alert, Empty, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import { useWorkspaceHeader } from "@/components/WorkspaceHeader";
import { faDate } from "@/lib/types";

interface VaultItem {
  id: number;
  groupName: string;
  label: string;
  value: string;
  fileUrl: string | null;
  fileName: string | null;
  kind: "info" | "file";
  isShared: boolean;
  updatedAt: string | null;
}

interface Group {
  name: string;
  count: number;
  items: VaultItem[];
}

interface Payload {
  user: { id: number; fullName: string; phone: string; role: string };
  items: VaultItem[];
  groups: Group[];
  counts?: { texts: number; files: number };
}

/** مالک: مشاهده بانک مدارک مشتری — فقط خواندنی، برای پشتیبانی و داوری */
export default function AdminUserVaultPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  // بانک مدارک دو بخش است: متن‌های مهم و فایل‌های مهم
  const [section, setSection] = useState<"texts" | "files">("texts");

  useEffect(() => {
    api
      .get<Payload>(`/api/admin/vault/${id}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [id]);

  // فقط گروه‌های بخش انتخاب‌شده
  const groups = useMemo(() => {
    const list = data?.groups ?? [];
    const want = section === "files" ? "file" : "info";
    const counts = new Map<string, number>();
    (data?.items ?? []).forEach((i) => {
      if (i.kind !== want) return;
      counts.set(i.groupName, (counts.get(i.groupName) ?? 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([name, count]) => ({
        name,
        count,
        items: list.flatMap((g) =>
          g.name === name ? g.items.filter((i) => i.kind === want) : [],
        ),
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fa"));
  }, [data, section]);

  useWorkspaceHeader(
    { title: data ? `بانک مدارک ${data.user.fullName}` : undefined },
    !!data,
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="page-title page-title flex items-center gap-2">
              <Icon name="archive" size={20} className="text-accent" />
              بانک مدارک {data?.user.fullName ?? ""}
            </h1>
            {data && (
              <p className="mt-0.5 text-[13px] text-muted" dir="ltr">
                {data.user.phone}
              </p>
            )}
          </div>
        </div>
        {data && (
          <span className="badge bg-ink/[0.06] text-muted">
            {data.items.length.toLocaleString("fa-IR")} قلم
          </span>
        )}
      </header>

      {/* دو بخش بانک مدارک */}
      <div className="card flex flex-wrap gap-2 p-3">
        <button
          onClick={() => setSection("texts")}
          className={`chip ${section === "texts" ? "chip-active" : ""}`}
        >
          <Icon name="tag" size={13} />
          متن‌های مهم
          <span className="opacity-60">
            {(
              data?.counts?.texts ??
              data?.items.filter((i) => i.kind === "info").length ??
              0
            ).toLocaleString("fa-IR")}
          </span>
        </button>
        <button
          onClick={() => setSection("files")}
          className={`chip ${section === "files" ? "chip-active" : ""}`}
        >
          <Icon name="doc" size={13} />
          فایل‌های مهم
          <span className="opacity-60">
            {(
              data?.counts?.files ??
              data?.items.filter((i) => i.kind === "file").length ??
              0
            ).toLocaleString("fa-IR")}
          </span>
        </button>
      </div>

      <Alert tone="info">
        این اطلاعات فقط برای پشتیبانی، رسیدگی به شکایت و بررسی‌های مالی قابل
        مشاهده است — دست‌نخورده باقی می‌ماند و قابل ویرایش نیست.
      </Alert>

      {error && <Alert>{error}</Alert>}

      {data === null ? (
        <Spinner />
      ) : groups.length === 0 ? (
        <Empty
          text={
            section === "texts"
              ? "این کاربر هیچ متن مهمی ثبت نکرده است"
              : "این کاربر هیچ فایلی در بانک مدارک ثبت نکرده است"
          }
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {groups.map((g) => (
            <section key={g.name} className="card overflow-hidden p-0">
              <header className="flex items-center justify-between border-b border-line bg-panel2 px-4 py-3">
                <span className="text-xs font-semibold">{g.name}</span>
                <span className="badge bg-ink/[0.06] text-muted">
                  {g.count.toLocaleString("fa-IR")}
                </span>
              </header>
              <ul className="divide-y divide-line">
                {g.items.map((it) => (
                  <li key={it.id} className="flex items-center gap-3 p-3.5">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink/[0.06] text-muted">
                      <Icon
                        name={it.kind === "file" ? "doc" : "tag"}
                        size={15}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-bold">
                          {it.label}
                        </span>
                        {it.isShared && (
                          <span className="badge bg-success/10 text-success">
                            ارسال‌شده به اپراتور
                          </span>
                        )}
                      </div>
                      {it.kind === "file" ? (
                        <a
                          href={fileUrl(it.fileUrl!) || "#"}
                          target="_blank"
                          rel="noreferrer"
                          className="block truncate text-[13px] text-accent hover:underline"
                          dir="ltr"
                        >
                          {it.fileName}
                        </a>
                      ) : (
                        <p
                          className="truncate text-[13px] text-muted"
                          dir="auto"
                        >
                          {it.value || "—"}
                        </p>
                      )}
                    </div>
                    {it.updatedAt && (
                      <span className="shrink-0 text-[12px] text-muted">
                        {faDate(it.updatedAt)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
