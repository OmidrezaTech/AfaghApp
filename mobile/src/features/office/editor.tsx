import { useState } from "react";
import { Switch } from "react-native";
import { asciiDigits, searchText } from "@/core/format";
import { confirmAction } from "@/features/orders/screens";
import { useAccountResource, useOnlineAction } from "@/features/workspace/repository";
import { Action, Copy, Field, Item, LoadState, Notice, Page, Panel, State, Heading } from "@/ui/native";

export type Entry = { id: number } & Record<string, unknown>;
export type FieldSpec = {
  key: string;
  label: string;
  kind?: "text" | "number" | "switch" | "long";
  required?: boolean;
  initial?: string | number | boolean;
  secure?: boolean;
};

function isDefined(value: unknown): value is string | number | boolean {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

export function Editor({ fields, initial, submit, pending, submitLabel = "ذخیره", cancel }: {
  fields: FieldSpec[];
  initial?: Record<string, unknown>;
  submit: (values: Record<string, string | number | boolean>) => void;
  pending: boolean;
  submitLabel?: string;
  cancel?: () => void;
}) {
  const [values, setValues] = useState<Record<string, string | number | boolean>>(() => Object.fromEntries(
    fields.map((field) => {
      const current = initial?.[field.key];
      return [field.key, isDefined(current) ? current : field.initial ?? (field.kind === "switch" ? false : "")];
    }),
  ));
  const [error, setError] = useState("");

  function apply() {
    const body: Record<string, string | number | boolean> = {};
    for (const field of fields) {
      const value = values[field.key];
      if (field.kind === "switch") {
        body[field.key] = value === true;
        continue;
      }
      const text = String(value ?? "").trim();
      if (field.required && !text) {
        setError("این مقدار را وارد کنید: " + field.label);
        return;
      }
      if (field.kind === "number") {
        if (!text && !field.required) continue;
        const normalized = asciiDigits(text);
        if (!/^\d+$/.test(normalized) || !Number.isSafeInteger(Number(normalized))) {
          setError("عدد معتبر وارد کنید: " + field.label);
          return;
        }
        body[field.key] = Number(normalized);
      } else {
        body[field.key] = text;
      }
    }
    setError("");
    submit(body);
  }

  return <Panel>
    {fields.map((field) => field.kind === "switch" ? <Panel key={field.key}>
      <Copy>{field.label}</Copy>
      <Switch accessibilityLabel={field.label} value={values[field.key] === true} disabled={pending}
        onValueChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))} />
    </Panel> : <Field key={field.key} label={field.label} value={String(values[field.key] ?? "")}
      multiline={field.kind === "long"} secureTextEntry={field.secure} autoCorrect={field.secure ? false : undefined}
      autoCapitalize={field.secure ? "none" : undefined} ltr={field.kind === "number"}
      keyboardType={field.kind === "number" ? "number-pad" : "default"} maxLength={field.kind === "long" ? 30000 : 1000}
      editable={!pending} onChangeText={(text) => setValues((current) => ({ ...current, [field.key]: text }))} />)}
    {error ? <Notice message={error} warning /> : null}
    <Action label={submitLabel} onPress={apply} pending={pending} />
    {cancel ? <Action label="انصراف" variant="secondary" onPress={cancel} disabled={pending} /> : null}
  </Panel>;
}

export function CollectionContent({ rows, fields, createPath, updatePath, display, summary, fixed, onDetails }: {
  rows: Entry[];
  fields: FieldSpec[];
  createPath: string;
  updatePath: (id: number) => string;
  display: string;
  summary?: string;
  fixed?: Record<string, unknown>;
  onDetails?: (id: number) => void;
}) {
  const change = useOnlineAction();
  const [selected, setSelected] = useState<Entry | "new" | null>(null);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(20);
  const filtered = rows.filter((entry) => searchText(String(entry[display] ?? "")).includes(searchText(query)));
  return <>
    <Field label="جست‌وجو" value={query} onChangeText={(text) => { setQuery(text); setLimit(20); }} />
    <Action label="افزودن" onPress={() => { change.reset(); setSelected("new"); }} disabled={change.isPending} icon="add-outline" />
    {change.error ? <Notice message={change.error.message} warning /> : null}
    {selected ? <Editor key={selected === "new" ? "new" : selected.id} fields={fields}
      initial={selected === "new" ? undefined : selected} pending={change.isPending} cancel={() => setSelected(null)}
      submit={(body) => {
        change.mutate({ path: selected === "new" ? createPath : updatePath(selected.id),
          method: selected === "new" ? "POST" : "PATCH", body: { ...body, ...fixed } }, { onSuccess: () => setSelected(null) });
      }} /> : null}
    {filtered.length ? filtered.slice(0, limit).map((entry) => <Panel key={entry.id}>
      <Item title={String(entry[display] ?? entry.id)} summary={summary && typeof entry[summary] === "string" ? String(entry[summary]) : undefined}
        onPress={onDetails ? () => onDetails(entry.id) : undefined} />
      <Action label="ویرایش" variant="secondary" disabled={change.isPending} onPress={() => { change.reset(); setSelected(entry); }} />
      <Action label="حذف" variant="danger" disabled={change.isPending} onPress={() => confirmAction("حذف رکورد", String(entry[display] ?? ""),
        () => change.mutate({ path: updatePath(entry.id), method: "DELETE" }, { onSuccess: () => setSelected(null) }))} />
    </Panel>) : <State title="رکوردی پیدا نشد" />}
    {filtered.length > limit ? <Action label="موارد بیشتر" variant="secondary" onPress={() => setLimit((value) => value + 20)} /> : null}
  </>;
}

export function CollectionPage({ title, path, ...options }: {
  title: string; path: string;
} & Omit<Parameters<typeof CollectionContent>[0], "rows">) {
  const result = useAccountResource<Entry[]>(path);
  return <Page refresh={() => void result.refetch()} refreshing={result.isRefetching}>
    <Heading title={title} />
    {result.data ? <CollectionContent rows={result.data.value} {...options} />
      : <LoadState error={result.error} retry={() => void result.refetch()} />}
  </Page>;
}
