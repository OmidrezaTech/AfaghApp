import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { z } from "zod";
import { useSession } from "@/auth/session";
import { date, number } from "@/core/format";
import { wakeOutbox } from "@/offline/outbox-runtime";
import { discardOutbox, listOutbox, retryOutbox } from "@/offline/outbox-store";
import { Action, Copy, Heading, LoadState, Notice, Page, Panel, State } from "@/ui/native";

const states = {
  pending: "در صف ارسال",
  failed: "ناموفق",
  conflict: "نیازمند بررسی",
  applied: "تأییدشده توسط سرور",
};

export default function OutboxScreen() {
  const router = useRouter();
  const { orderOperation } = useLocalSearchParams<{ orderOperation?: string }>();
  const { scope, status, user } = useSession();
  const client = useQueryClient();
  const key = ["account", scope, "outbox"];
  const pending = useQuery({
    queryKey: key,
    enabled: !!scope,
    queryFn: () => listOutbox(scope!),
    networkMode: "always",
  });
  const action = useMutation({
    networkMode: "always",
    mutationFn: ({ id, retry }: { id: string; retry: boolean }) => retry ? retryOutbox(scope!, id) : discardOutbox(scope!, id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: key });
      wakeOutbox();
    },
  });
  const tracked = z.uuid().safeParse(orderOperation);
  const receipt = tracked.success ? pending.data?.find((row) => row.kind === "order" && row.operation_id === tracked.data) : undefined;
  const confirmedOrder = receipt?.status === "applied" && user?.role === "customer" ? receipt.entity_id : null;
  useEffect(() => {
    if (confirmedOrder && scope === useSession.getState().scope) {
      router.replace({ pathname: "/customer/orders/[id]", params: { id: String(confirmedOrder) } });
    }
  }, [confirmedOrder, router, scope]);
  return <Page refresh={() => { void pending.refetch(); wakeOutbox(); }} refreshing={pending.isRefetching}>
    <Heading title="صف ارسال" summary="درخواست‌ها و پیام‌ها پس از اتصال، با تأیید سرور ثبت می‌شوند." />
    {status === "offline" ? <Notice message="آفلاین · عملیات در صف این حساب می‌مانند." /> : null}
    {receipt?.status === "pending" ? <Notice message="پس از تأیید سرور، جزئیات این درخواست باز می‌شود." /> : null}
    {action.error ? <Notice message={action.error.message} warning /> : null}
    {!pending.data ? <LoadState error={pending.error} retry={() => void pending.refetch()} /> : pending.data.length === 0
      ? <State title="عملیاتی در صف نیست" icon="cloud-done-outline" />
      : pending.data.map((item) => {
        const orderId = item.kind === "order" ? item.entity_id : Number(item.resource.slice("message:".length));
        return <Panel key={item.operation_id} accent={item.status === "pending"}>
          <Copy variant="heading">{item.kind === "order" ? "درخواست جدید" : "پیام سفارش " + number(orderId ?? 0)}</Copy>
          <Copy tone={item.status === "failed" || item.status === "conflict" ? "danger" : "muted"}>
            {states[item.status]} · {date(item.created_at)}
          </Copy>
          {item.error ? <Notice message={item.error} warning={item.status !== "pending"} /> : null}
          {item.status === "applied" && orderId && user?.role === "customer" ? <Action label="نمایش سفارش"
            variant="secondary" onPress={() => router.push({ pathname: "/customer/orders/[id]", params: { id: String(orderId) } })} /> : null}
          {item.status === "failed" || item.status === "conflict" ? <Action label="تلاش دوباره" variant="secondary"
            pending={action.isPending} onPress={() => action.mutate({ id: item.operation_id, retry: true })} /> : null}
          {item.status !== "pending" ? <Action label="حذف از فهرست محلی" variant="secondary"
            disabled={action.isPending} onPress={() => action.mutate({ id: item.operation_id, retry: false })} /> : null}
        </Panel>;
      })}
  </Page>;
}
