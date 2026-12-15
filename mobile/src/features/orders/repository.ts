import { useQuery } from "@tanstack/react-query";
import { request } from "@/api/client";
import { apiOrigin } from "@/api/config";
import { offlineRead } from "@/offline/read";
import { useAccountResource } from "@/features/workspace/repository";
import { messageHistory, orderSummary, type Invoice, type Message, type Order } from "./contracts";

const catalogPath = "/api/orders/service-catalog";
const catalogScope = "public:" + (apiOrigin ?? "unconfigured");
type CatalogRow = { id: number; name: string; items: { id: number; name: string; basePrice: number }[] };

export function useOrderCatalog() {
  return useQuery({
    queryKey: [catalogScope, catalogPath],
    queryFn: ({ signal }) => offlineRead(catalogScope, catalogPath, 7 * 24 * 60 * 60 * 1000,
      () => request<CatalogRow[]>(catalogPath, { signal }), () => !signal.aborted),
    networkMode: "always",
    refetchOnReconnect: "always",
  });
}

export function useOrdersList() {
  return useAccountResource<Order[]>("/api/orders/mine", { cache: (orders) => orders.map(orderSummary) });
}

export function useOrder(id: number) {
  return useAccountResource<Order>("/api/orders/" + id, { cache: orderSummary, enabled: id > 0 });
}

export function useOrderChat(id: number, enabled: boolean) {
  return useAccountResource<Message[]>("/api/orders/" + id + "/chat", { cache: messageHistory, enabled });
}

export function useInvoice(id: number, enabled: boolean) {
  return useAccountResource<Invoice | null>("/api/orders/" + id + "/invoice", { enabled });
}
