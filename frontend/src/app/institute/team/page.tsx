"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Empty, Spinner, Stars } from "@/components/ui";
import Icon from "@/components/Icon";

interface Member {
  id: number;
  fullName: string;
  phone: string;
  role: string;
  isOnline: boolean;
  avgRating: number;
  ratingCount: number;
}

export default function TeamPage() {
  const [team, setTeam] = useState<Member[] | null>(null);
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  const load = () => api.get<Member[]>("/api/users/team").then(setTeam).catch(() => setTeam([]));
  useEffect(() => {
    load();
  }, []);

  const invite = async () => {
    setError("");
    setOk("");
    try {
      await api.post("/api/users/team/invite", { phone, fullName });
      setOk("عضو به تیم اضافه شد");
      setPhone("");
      setFullName("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const remove = async (id: number) => {
    setError("");
    try {
      await api.del(`/api/users/team/${id}`);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (!team) return <Spinner />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-black">تیم من</h1>

      <div className="card space-y-3 p-5">
        <h2 className="text-sm font-bold">دعوت اپراتور جدید</h2>
        <input className="input" dir="ltr" placeholder="09xxxxxxxxx" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <input className="input" placeholder="نام و نام خانوادگی" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <button className="btn-primary w-full" disabled={phone.length < 10} onClick={invite}>
          <Icon name="plus" size={16} />
          افزودن به تیم
        </button>
      </div>

      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      {team.length === 0 ? (
        <Empty text="هنوز عضوی ندارید" />
      ) : (
        <div className="card divide-y divide-line">
          {team.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-3 p-4">
              <div>
                <div className="text-sm font-bold">
                  {m.fullName} {m.role === "institute_manager" && <span className="badge bg-brand/10 text-brand">مدیر</span>}
                </div>
                <div className="text-xs text-muted" dir="ltr">{m.phone}</div>
              </div>
              <div className="flex items-center gap-3">
                <Stars value={m.avgRating} size="text-xs" />
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${m.isOnline ? "bg-success" : "bg-muted/40"}`} title={m.isOnline ? "آنلاین" : "آفلاین"} />
                {m.role !== "institute_manager" && (
                  <button className="text-xs text-danger" onClick={() => remove(m.id)}>
                    حذف
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
