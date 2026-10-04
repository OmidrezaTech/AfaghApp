"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import Icon from "@/components/Icon";
import Dialog from "@/components/Dialog";

export interface VaultItemLite {
  id: number;
  groupName: string;
  label: string;
  value: string;
  fileUrl: string | null;
  fileName: string | null;
  kind: "info" | "file";
}

type Tab = "texts" | "files" | "new";

const SECTION_LABEL: Record<Tab, string> = {
  texts: "متن‌های مهم",
  files: "فایل‌های مهم",
  new: "قلم تازه",
};

const GROUP_HINTS = [
  "اطلاعات هویتی",
  "اطلاعات تماس",
  "اطلاعات بانکی",
  "اطلاعات خودرو",
  "مدارک",
  "سایر",
];

/**
 * مودال «ارسال از بانک مدارک» — بانک به دو بخش تقسیم شده است:
 *   ۱) متن‌های مهم (فیلد اطلاعاتی)   ۲) فایل‌های مهم (مدرک آپلودی)
 * علاوه بر انتخاب قلم‌های موجود، می‌توان قلم تازه ساخت و همان لحظه فرستاد (بدون آپلود).
 */
export default function VaultPicker({
  open,
  orderId,
  onClose,
  onSent,
}: {
  open: boolean;
  /** اگر داده شود، انتخاب سفارش نمایش داده نمی‌شود */
  orderId?: number;
  onClose: () => void;
  onSent?: (messages: any[]) => void;
}) {
  const [items, setItems] = useState<VaultItemLite[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<Tab>("texts");
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("");
  const [picked, setPicked] = useState<number[]>([]);

  // سفارش مقصد (وقتی از صفحه بانک مدارک باز می‌شود)
  const [orders, setOrders] = useState<{ id: number; title: string }[]>([]);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // قلم تازه
  const [draft, setDraft] = useState({ label: "", value: "", groupName: "" });

  useEffect(() => {
    if (!open) return;
    setTab("texts");
    setQ("");
    setGroup("");
    setPicked([]);
    setErr("");
    setDraft({ label: "", value: "", groupName: "" });
    setLoading(true);
    api
      .get<{ items: VaultItemLite[]; groups: { name: string }[] }>("/api/vault")
      .then((r) => {
        setItems(r.items ?? []);
        setGroups((r.groups ?? []).map((g) => g.name));
      })
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));

    if (orderId === undefined) {
      setTarget("");
      api
        .get<any[]>("/api/orders/mine")
        .then((list) =>
          setOrders(
            (list ?? []).map((o) => ({
              id: o.id,
              title: `#${o.id} — ${o.serviceTypeName ?? o.title ?? "سفارش"}`,
            })),
          ),
        )
        .catch(() => setOrders([]));
    }
  }, [open, orderId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const texts = useMemo(() => items.filter((i) => i.kind === "info"), [items]);
  const files = useMemo(() => items.filter((i) => i.kind === "file"), [items]);

  const current = tab === "files" ? files : texts;
  const groupsOf = useMemo(() => {
    const set = new Set(current.map((i) => i.groupName));
    return Array.from(set);
  }, [current]);

  const shown = useMemo(() => {
    let list = current;
    if (group) list = list.filter((i) => i.groupName === group);
    const s = q.trim();
    if (s)
      list = list.filter(
        (i) => i.label.includes(s) || (i.value ?? "").includes(s),
      );
    return list;
  }, [current, group, q]);

  const toggle = (id: number) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const targetOrder = orderId ?? (target ? Number(target) : 0);

  const share = async (
    newItems: { label: string; value: string; groupName: string }[] = [],
  ) => {
    if (!targetOrder) {
      setErr("سفارش مقصد را انتخاب کنید");
      setTab("texts");
      return;
    }
    if (!picked.length && !newItems.length) {
      setErr("حداقل یک قلم را انتخاب کنید");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const r = await api.post<{ sent: number; messages: any[] }>(
        "/api/vault/share",
        {
          orderId: targetOrder,
          itemIds: picked,
          newItems,
        },
      );
      onSent?.(r.messages ?? []);
      onClose();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  /** ساخت قلم تازه در بانک مدارک و ارسال فوری آن — بدون آپلود */
  const sendNew = async () => {
    if (draft.label.trim().length < 2) {
      setErr("عنوان قلم را کامل بنویسید");
      return;
    }
    if (!draft.value.trim()) {
      setErr("مقدار قلم را بنویسید");
      return;
    }
    await share([
      {
        label: draft.label.trim(),
        value: draft.value.trim(),
        groupName: draft.groupName.trim() || "عمومی",
      },
    ]);
  };

  if (!open) return null;

  const toggleAll = () => {
    const ids = shown.map((i) => i.id);
    setPicked((p) =>
      ids.every((id) => p.includes(id))
        ? p.filter((x) => ids.indexOf(x) < 0)
        : Array.from(new Set([...p, ...ids])),
    );
  };

  return (
    <Dialog open={open} onClose={onClose} title="ارسال از بانک مدارک">
      <div className="dialog-body space-y-4">
        {err && <div className="text-xs text-danger">{err}</div>}

        {orderId === undefined && (
          <div>
            <label className="label">سفارش مقصد</label>
            {orders.length === 0 ? (
              <p className="text-[11px] text-muted">
                سفارشی برای ارسال پیدا نشد.
              </p>
            ) : (
              <select
                aria-label="سفارش مقصد"
                className="input"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option value="">— انتخاب سفارش —</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {/* دو بخش بانک مدارک */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTab("texts")}
            className={`chip ${tab === "texts" ? "chip-active" : ""}`}
          >
            <Icon name="tag" size={13} />
            متن‌های مهم
            <span className="opacity-60">
              {texts.length.toLocaleString("fa-IR")}
            </span>
          </button>
          <button
            onClick={() => setTab("files")}
            className={`chip ${tab === "files" ? "chip-active" : ""}`}
          >
            <Icon name="doc" size={13} />
            فایل‌های مهم
            <span className="opacity-60">
              {files.length.toLocaleString("fa-IR")}
            </span>
          </button>
          <button
            onClick={() => setTab("new")}
            className={`chip ${tab === "new" ? "chip-active" : ""}`}
          >
            <Icon name="plus" size={13} />
            قلم تازه
          </button>
        </div>

        {tab === "new" ? (
          <div className="space-y-3 rounded-xl border border-line p-3">
            <p className="text-[11px] leading-6 text-muted">
              بدون آپلود فایل: عنوان و مقدار را بنویسید؛ در بانک مدارک ذخیره
              می‌شود و همان لحظه برای طرف سفارش فرستاده می‌شود.
            </p>
            <div>
              <label className="field">
                <span className="label">گروه</span>
                <input
                  className="input"
                  list="vault-picker-groups"
                  placeholder="مثلا: اطلاعات هویتی"
                  value={draft.groupName}
                  onChange={(e) =>
                    setDraft({ ...draft, groupName: e.target.value })
                  }
                />
              </label>
              <datalist id="vault-picker-groups">
                {Array.from(new Set([...groups, ...GROUP_HINTS])).map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="field">
                <span className="label">عنوان</span>
                <input
                  className="input"
                  placeholder="مثلا: کد ملی"
                  value={draft.label}
                  onChange={(e) =>
                    setDraft({ ...draft, label: e.target.value })
                  }
                />
              </label>
            </div>
            <div>
              <label className="field">
                <span className="label">مقدار</span>
                <textarea
                  className="input min-h-[80px]"
                  placeholder="مثلا: ۰۰۱۲۳۴۵۶۷۸"
                  value={draft.value}
                  onChange={(e) =>
                    setDraft({ ...draft, value: e.target.value })
                  }
                />
              </label>
            </div>
            <button
              className="btn-primary w-full"
              disabled={busy}
              onClick={sendNew}
            >
              <Icon name="send" size={15} />
              ذخیره در بانک مدارک و ارسال
            </button>
          </div>
        ) : (
          <>
            <div className="relative">
              <Icon
                name="search"
                size={15}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                aria-label="جستجو"
                className="input pr-9"
                placeholder={`جستجو در ${SECTION_LABEL[tab]}…`}
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>

            {groupsOf.length > 1 && (
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setGroup("")}
                  className={`chip ${!group ? "chip-active" : ""}`}
                >
                  همه
                </button>
                {groupsOf.map((g) => (
                  <button
                    key={g}
                    onClick={() => setGroup(group === g ? "" : g)}
                    className={`chip ${group === g ? "chip-active" : ""}`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted">
                {loading
                  ? "در حال بارگذاری…"
                  : `${shown.length.toLocaleString("fa-IR")} قلم در «${SECTION_LABEL[tab]}»`}
              </span>
              {shown.length > 0 && (
                <button className="btn-ghost btn-sm" onClick={toggleAll}>
                  انتخاب همه
                </button>
              )}
            </div>

            <div className="nav-scroll max-h-64 space-y-1 overflow-y-auto rounded-xl border border-line p-2">
              {!loading && shown.length === 0 && (
                <p className="p-3 text-center text-[11px] text-muted">
                  {tab === "texts"
                    ? "هنوز متن مهمی ثبت نشده است."
                    : "هنوز فایلی آپلود نشده است."}
                </p>
              )}
              {shown.map((it) => (
                <label
                  key={it.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-[12px] hover:bg-ink/[0.04]"
                >
                  <input
                    type="checkbox"
                    checked={picked.includes(it.id)}
                    onChange={() => toggle(it.id)}
                  />
                  <Icon
                    name={it.kind === "file" ? "doc" : "tag"}
                    size={14}
                    className="shrink-0 text-muted"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{it.label}</span>
                    <span className="block truncate text-[10px] text-muted">
                      {it.kind === "file" ? (
                        <span
                          className="block truncate text-[10px] text-accent"
                          dir="ltr"
                        >
                          {it.fileName}
                        </span>
                      ) : (
                        <span className="block truncate text-[10px] text-muted">
                          {(it.value || "—").slice(0, 60)}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="mr-auto shrink-0 text-[10px] text-muted">
                    {it.groupName}
                  </span>
                </label>
              ))}
            </div>

            <button
              className="btn-primary w-full"
              disabled={busy || !picked.length || !targetOrder}
              onClick={() => share()}
            >
              <Icon name="send" size={15} />
              ارسال{" "}
              {picked.length
                ? `(${picked.length.toLocaleString("fa-IR")} قلم)`
                : ""}
            </button>
            <p className="text-center text-[10px] text-muted">
              عنوان و گروه هر قلم همراه پیام فرستاده می‌شود.
            </p>
          </>
        )}
      </div>
    </Dialog>
  );
}
