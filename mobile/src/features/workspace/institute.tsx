import { useState } from "react";
import { recheckSession, useSession } from "@/auth/session";
import { asciiDigits, date, iranianPhone, money, number } from "@/core/format";
import { Editor, type FieldSpec } from "@/features/office/editor";
import { confirmAction } from "@/features/orders/screens";
import { Action, Copy, Field, Item, LoadState, Notice, Panel, State } from "@/ui/native";
import { useAccountResource, useOnlineAction } from "./repository";

type Contract = {
  payType: string; commissionPercent: number | null; fixedSalary: number | null;
  durationMonths: number | null; trialDays: number | null; monthlyLeaveDays: number | null;
  workingHours?: string; benefits?: string; legalTerms?: string; status?: string;
};

function ContractBody({ contract }: { contract: Contract }) {
  return <>
    <Copy>{contract.payType === "salary" ? "حقوق ثابت " + money(contract.fixedSalary ?? 0)
      : "کارمزد " + number(contract.commissionPercent ?? 0) + " درصد"}</Copy>
    {contract.durationMonths !== null ? <Copy>مدت قرارداد {number(contract.durationMonths)} ماه</Copy> : null}
    {contract.trialDays !== null ? <Copy>دورهٔ آزمایشی {number(contract.trialDays)} روز</Copy> : null}
    {contract.monthlyLeaveDays !== null ? <Copy>مرخصی ماهانه {number(contract.monthlyLeaveDays)} روز</Copy> : null}
    {contract.workingHours ? <Copy>{contract.workingHours}</Copy> : null}
    {contract.benefits ? <Copy>{contract.benefits}</Copy> : null}
    {contract.legalTerms ? <Copy>{contract.legalTerms}</Copy> : null}
  </>;
}

function MemberContract({ id }: { id: number }) {
  const result = useAccountResource<Contract | null>("/api/users/team/" + id + "/contract");
  return <Panel>
    <Copy variant="heading">قرارداد عضو</Copy>
    {result.data ? result.data.value ? <ContractBody contract={result.data.value} /> : <State title="قراردادی ثبت نشده است" />
      : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Panel>;
}

const invitePath = "/api/users/team/pending-invites";
const attendancePath = "/api/users/institute/attendance";
type Invite = Contract & { id: number; phone: string; code: string };
type Attendance = { operatorId: number; day: string; status: string; note: string };
type Member = { id: number; fullName: string; phone: string };
const attendanceLabels: Record<string, string> = { present: "حاضر", leave: "مرخصی", off: "تعطیل" };

function AttendanceForm({ member }: { member: Member }) {
  const [day, setDay] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<string>();
  const [note, setNote] = useState("");
  const action = useOnlineAction();
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(asciiDigits(day)) && !!status;
  return <Panel>
    <Copy variant="heading">ثبت حضور {member.fullName}</Copy>
    <Field label="تاریخ میلادی (YYYY-MM-DD)" ltr value={day} onChangeText={setDay} maxLength={10} />
    {Object.entries(attendanceLabels).map(([key, label]) => <Action key={key} label={label}
      variant={key === status ? "primary" : "secondary"} onPress={() => setStatus(key)} />)}
    <Field label="یادداشت" value={note} onChangeText={setNote} maxLength={500} />
    {action.error ? <Notice message={action.error.message} warning /> : null}
    {action.isSuccess ? <Notice message="وضعیت حضور در سرور ذخیره شد." /> : null}
    <Action label="ثبت وضعیت" pending={action.isPending} disabled={!valid} onPress={() => action.mutate({
      path: attendancePath, body: { operatorId: member.id, day: asciiDigits(day), status, note },
    })} />
  </Panel>;
}

export function TeamTools({ members, section }: { members: Member[]; section: "members" | "attendance" }) {
  const user = useSession((value) => value.user);
  const invites = useAccountResource<Invite[]>(invitePath, { enabled: section === "members" });
  const attendance = useAccountResource<Attendance[]>(attendancePath, { enabled: section === "attendance" });
  const action = useOnlineAction<{ message?: string }>();
  const [mode, setMode] = useState<"commission" | "salary">();
  const [selectedContract, setContract] = useState<number>();
  const [selectedAttendance, setAttendance] = useState<number>();
  const fields: FieldSpec[] = [
    { key: "phone", label: "شماره همراه اپراتور", required: true },
    mode === "salary" ? { key: "fixedSalary", label: "حقوق ثابت به تومان", kind: "number", required: true }
      : { key: "commissionPercent", label: "درصد کارمزد", kind: "number", required: true },
    { key: "durationMonths", label: "مدت قرارداد به ماه", kind: "number" },
    { key: "workingHours", label: "ساعت کاری" },
    { key: "trialDays", label: "روزهای دورهٔ آزمایشی", kind: "number" },
    { key: "monthlyLeaveDays", label: "روزهای مرخصی ماهانه", kind: "number" },
    { key: "benefits", label: "مزایا", kind: "long" },
    { key: "legalTerms", label: "شرایط قرارداد", kind: "long" },
  ];
  return <>
    {action.error ? <Notice message={action.error.message} warning /> : null}
    {action.data?.message ? <Notice message={action.data.message} /> : null}
    {section === "members" ? <><Panel>
      <Copy variant="heading">دعوت اپراتور</Copy>
      <Action label="قرارداد کارمزدی" variant={mode === "commission" ? "primary" : "secondary"}
        onPress={() => setMode("commission")} disabled={action.isPending} />
      <Action label="قرارداد حقوق ثابت" variant={mode === "salary" ? "primary" : "secondary"}
        onPress={() => setMode("salary")} disabled={action.isPending} />
      {mode ? <Editor key={mode} fields={fields} pending={action.isPending} cancel={() => setMode(undefined)} submitLabel="ارسال دعوت"
        submit={(body) => action.mutate({ path: "/api/users/team/invite",
          body: { ...body, phone: iranianPhone(String(body.phone)), payType: mode } }, { onSuccess: () => setMode(undefined) })} /> : null}
    </Panel>
    {invites.data?.value.length ? <Panel><Copy variant="heading">دعوت‌های منتظر پاسخ</Copy>
      {invites.data.value.map((invite) => <Panel key={invite.id}>
        <Copy>{invite.phone + " · " + invite.code}</Copy>
        <ContractBody contract={invite} />
        <Action label="لغو دعوت" variant="danger" disabled={action.isPending} onPress={() => confirmAction("لغو دعوت", invite.phone,
          () => action.mutate({ path: invitePath + "/" + invite.id, method: "DELETE" }))} />
      </Panel>)}
    </Panel> : invites.error ? <Notice message={invites.error.message} warning /> : null}</> : <>
      <Copy variant="heading">حضور هفتهٔ جاری</Copy>
      {attendance.data ? attendance.data.value.length ? attendance.data.value.map((row) => <Item key={row.operatorId + ":" + row.day}
      title={members.find((member) => member.id === row.operatorId)?.fullName || "اپراتور"}
      meta={attendanceLabels[row.status] + " · " + date(row.day)} summary={row.note} />)
      : <State title="برای این هفته حضوری ثبت نشده است" /> : <LoadState error={attendance.error} retry={() => void attendance.refetch()} />}
    </>}
    {members.map((member) => <Panel key={member.id}>
      <Item title={member.fullName} summary={member.phone} icon="person-outline" />
      {member.id !== user?.id ? section === "members" ? <>
        <Action label="نمایش قرارداد" variant="secondary" onPress={() => setContract(selectedContract === member.id ? undefined : member.id)} />
        {selectedContract === member.id ? <MemberContract id={member.id} /> : null}
        <Action label="خروج عضو از تیم" variant="danger" disabled={action.isPending}
          onPress={() => confirmAction("خروج عضو از تیم", member.fullName, () => action.mutate({ path: "/api/users/team/" + member.id, method: "DELETE" }))} />
      </> : <>
        <Action label="ثبت حضور" variant="secondary" onPress={() => setAttendance(selectedAttendance === member.id ? undefined : member.id)} />
        {selectedAttendance === member.id ? <AttendanceForm member={member} /> : null}
      </> : null}
    </Panel>)}
  </>;
}

type ReceivedInvite = Contract & { id: number; instituteName: string | null; managerName: string | null };
export function InstituteMembership() {
  const { user, status } = useSession();
  const online = status === "verified" && (user?.role === "customer" || user?.role === "operator");
  const result = useAccountResource<ReceivedInvite[]>("/api/users/institute/invites", { enabled: online });
  const action = useOnlineAction();
  if (!online || !result.data?.value.length) return null;
  return <Panel>
    <Copy variant="heading">دعوت‌نامه‌های همکاری</Copy>
    {action.error ? <Notice message={action.error.message} warning /> : null}
    {result.data.value.map((invite) => <Panel key={invite.id}>
      <Copy variant="heading">{invite.instituteName ?? "مؤسسه"}</Copy>
      {invite.managerName ? <Copy>{invite.managerName}</Copy> : null}
      <ContractBody contract={invite} />
      {([true, false] as const).map((accept) => <Action key={String(accept)} label={accept ? "پذیرش همکاری" : "رد دعوت"}
        variant={accept ? "primary" : "secondary"} disabled={action.isPending}
        onPress={() => confirmAction("پاسخ به دعوت همکاری", invite.instituteName ?? "مؤسسه",
          () => action.mutate({ path: "/api/users/institute/invites/" + invite.id + "/respond?accept=" + accept },
            { onSuccess: () => { void recheckSession(); } }))} />)}
    </Panel>)}
  </Panel>;
}
