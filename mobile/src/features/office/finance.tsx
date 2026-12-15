import { useState } from "react";
import { asciiDigits, date, money, number } from "@/core/format";
import { confirmAction } from "@/features/orders/screens";
import { PrivatePreview } from "@/features/workspace/protected-image";
import { useAccountResource, useOnlineAction } from "@/features/workspace/repository";
import { Action, Copy, Field, Heading, Item, LoadState, Notice, Page, Panel, State } from "@/ui/native";

type ReviewItem = { id: number; userName: string | null; amount: number; createdAt: string | null };
type Charge = ReviewItem & { declaredAmount: number };
type Settlement = ReviewItem & { sheba: string };
const prefix = "/api/wallet/";

function Review({ row, type }: { row: ReviewItem; type: "charges" | "settlements" }) {
  const action = useOnlineAction();
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState(false);
  const [seen, setSeen] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [amount, setAmount] = useState(String(row.amount));
  const charge = type === "charges";
  const validatedAmount = Number(asciiDigits(amount));
  const valid = /^\d+$/.test(asciiDigits(amount)) && Number.isSafeInteger(validatedAmount) && validatedAmount > 0;
  const endpoint = prefix + type + "/" + row.id;

  function resolve(approve: boolean) {
    const body = charge && approve ? { approve, note, amount: validatedAmount } : { approve, note };
    confirmAction(approve ? "تأیید نهایی" : "رد درخواست", row.userName ?? "درخواست " + number(row.id),
      () => action.mutate({ path: endpoint + "/review", body }));
  }

  return <Panel>
    <Item title={row.userName || "درخواست " + number(row.id)} summary={date(row.createdAt)} meta={money(row.amount)} />
    {charge ? <>
      <Copy>مبلغ اعلامی {money((row as Charge).declaredAmount)}</Copy>
      {preview ? <PrivatePreview id={row.id} resource="receipt" onLoaded={() => { setSeen(true); setImageError(false); }}
        onError={() => { setSeen(false); setImageError(true); }} />
        : <Action label="مشاهدهٔ تصویر رسید" variant="secondary" onPress={() => setPreview(true)} />}
      {imageError ? <Notice message="تصویر رسید باز نشد. تأیید نیاز به مشاهدهٔ رسید دارد." warning /> : null}
      <Field label="مبلغ نهایی به تومان" ltr value={amount} onChangeText={setAmount} keyboardType="number-pad" maxLength={14} />
      <Action label="اصلاح مبلغ" variant="secondary" disabled={!valid || validatedAmount === row.amount || action.isPending}
        onPress={() => confirmAction("اصلاح مبلغ", money(validatedAmount),
          () => action.mutate({ path: endpoint + "/amount", method: "PATCH", body: { amount: validatedAmount } }))} />
    </> : <Copy>{(row as Settlement).sheba}</Copy>}
    <Field label={charge ? "یادداشت یا علت رد" : "یادداشت تسویه"} multiline value={note} onChangeText={setNote} maxLength={500} />
    {action.error ? <Notice message={action.error.message} warning /> : null}
    <Action label={charge ? "تأیید شارژ" : "ثبت انجام تسویه"} disabled={charge && (!seen || !valid)}
      pending={action.isPending} onPress={() => resolve(true)} />
    <Action label="رد درخواست" variant="danger" disabled={charge && !note.trim()} pending={action.isPending} onPress={() => resolve(false)} />
  </Panel>;
}

export default function PaymentsAdmin() {
  const [mode, setMode] = useState<"charges" | "settlements">("charges");
  const charges = useAccountResource<Charge[]>(prefix + "charges/pending", { enabled: mode === "charges" });
  const settlements = useAccountResource<Settlement[]>(prefix + "settlements/pending", { enabled: mode === "settlements" });
  const result = mode === "charges" ? charges : settlements;
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    <Heading title="مالی و تسویه" />
    <Action label="رسیدهای شارژ" variant={mode === "charges" ? "primary" : "secondary"} onPress={() => setMode("charges")} />
    <Action label="درخواست‌های تسویه" variant={mode === "settlements" ? "primary" : "secondary"} onPress={() => setMode("settlements")} />
    {result.data ? result.data.value.length ? result.data.value.map((row) => <Review key={mode + ":" + row.id} row={row} type={mode} />)
      : <State title="عملیات در انتظار بررسی نیست" /> : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Page>;
}
