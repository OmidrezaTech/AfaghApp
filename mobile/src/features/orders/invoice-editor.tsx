import { useState } from "react";
import { asciiDigits, money, number } from "@/core/format";
import { useOnlineAction } from "@/features/workspace/repository";
import { Action, Copy, Field, Item, Notice, Panel } from "@/ui/native";
import { useOrderCatalog } from "./repository";
import type { Invoice } from "./contracts";

type Line = { serviceItemId: number; title: string; quantity: string; price: number; note: string };

export function InvoiceEditor({ orderId, serviceTypeId, invoice, onClose }: {
  orderId: number; serviceTypeId: number | null | undefined; invoice?: Invoice | null; onClose: () => void;
}) {
  const catalog = useOrderCatalog();
  const mutation = useOnlineAction();
  const [lines, setLines] = useState<Line[]>(() => invoice?.items.map((item) => ({
    serviceItemId: item.serviceItemId, title: item.title, quantity: String(item.quantity), price: item.unitPrice, note: item.note ?? "",
  })) ?? []);
  const [note, setNote] = useState(invoice?.note ?? "");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(12);
  const results = [...(catalog.data?.value ?? [])].sort((a, b) => Number(b.id === serviceTypeId) - Number(a.id === serviceTypeId))
    .flatMap((category) => category.items).filter((item) => item.name.includes(query.trim()) && !lines.some((line) => line.serviceItemId === item.id));
  const valid = lines.length > 0 && lines.every((line) => /^[1-9]\d?$/.test(asciiDigits(line.quantity)));
  return <Panel>
    <Copy variant="heading">{invoice ? "ویرایش فاکتور" : "صدور فاکتور"}</Copy>
    {catalog.error ? <Notice message={catalog.error.message} warning /> : null}
    {catalog.data?.cached ? <Notice message="تعرفهٔ نهایی هنگام ثبت از سرور تعیین می‌شود." /> : null}
    {lines.map((line) => <Panel key={line.serviceItemId}>
      <Copy>{line.title + " · " + money(line.price)}</Copy>
      <Field label="تعداد" ltr value={line.quantity} maxLength={2} keyboardType="number-pad"
        onChangeText={(quantity) => setLines((current) => current.map((item) => item.serviceItemId === line.serviceItemId ? { ...item, quantity } : item))} />
      <Field label="توضیح قلم" value={line.note} maxLength={300}
        onChangeText={(text) => setLines((current) => current.map((item) => item.serviceItemId === line.serviceItemId ? { ...item, note: text } : item))} />
      <Action label="حذف قلم" variant="secondary" onPress={() => setLines((current) => current.filter((item) => item.serviceItemId !== line.serviceItemId))} />
    </Panel>)}
    <Field label="جست‌وجوی قلم نرخنامه" value={query} onChangeText={(text) => { setQuery(text); setLimit(12); }} />
    {results.slice(0, limit).map((item) => <Item key={item.id} title={item.name} meta={money(item.basePrice)} icon="add-outline"
      onPress={() => setLines((current) => [...current, { serviceItemId: item.id, title: item.name, quantity: "1", price: item.basePrice, note: "" }])} />)}
    {results.length > limit ? <Action variant="secondary" label={"تعرفه‌های بیشتر (" + number(results.length) + ")"}
      onPress={() => setLimit((value) => value + 12)} /> : null}
    <Field label="یادداشت فاکتور" value={note} onChangeText={setNote} maxLength={600} />
    {mutation.error ? <Notice message={mutation.error.message} warning /> : null}
    <Action label="ثبت فاکتور" pending={mutation.isPending} disabled={!valid} onPress={() => mutation.mutate({
      path: "/api/orders/" + orderId + "/invoice",
      method: invoice ? "PUT" : "POST",
      body: { note, items: lines.map((line) => ({
        serviceItemId: line.serviceItemId, quantity: Number(asciiDigits(line.quantity)), note: line.note,
      })) },
    }, { onSuccess: onClose })} />
    <Action label="بستن فاکتور" variant="secondary" disabled={mutation.isPending} onPress={onClose} />
  </Panel>;
}
