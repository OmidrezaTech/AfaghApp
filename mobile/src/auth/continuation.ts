import type { Href } from "expo-router";
import { positiveId } from "@/core/format";
import { officeMenu } from "@/features/office/navigation";
import { canOpen, type Person } from "./access";

type IntentParams = { service?: unknown; item?: unknown; order?: unknown };

function safeId(value: unknown): string | undefined {
  return typeof value === "string" && positiveId(value) ? value : undefined;
}

export function newOrderLogin(service: string, item?: string): Href {
  return { pathname: "/login", params: item ? { service, item } : { service } };
}

export function workspaceLogin(pathname: string, params: IntentParams): Href {
  const service = safeId(params.service);
  if (pathname === "/customer/new" && service) return newOrderLogin(service, safeId(params.item));
  const order = safeId(/^\/customer\/orders\/([^/]+)$/.exec(pathname)?.[1]);
  return order ? { pathname: "/login", params: { order } } : "/login";
}

export function afterLogin(user: Person, params: IntentParams): Href {
  if (user.status !== "active") return "/pending";
  if (user.role === "operator") return "/operator";
  if (user.role === "institute_manager") return "/institute";
  if (user.role === "admin") return "/office/admin";
  if (user.role === "support") {
    if (user.permissions.dashboard) return "/office/admin";
    if (user.permissions.chats) return "/office/support";
    return officeMenu.find(({ permission, also }) => canOpen(user, true, ["support"], permission)
      && (!also || canOpen(user, true, ["support"], also)))?.href ?? "/account";
  }
  const order = safeId(params.order);
  if (order) return { pathname: "/customer/orders/[id]", params: { id: order } };
  const service = safeId(params.service);
  if (!service) return "/customer";
  const item = safeId(params.item);
  return { pathname: "/customer/new", params: item ? { service, item } : { service } };
}
