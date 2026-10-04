"use client";

import Link from "next/link";
import { faDate, money, type Order } from "@/lib/types";
import { StatusBadge } from "./ui";

export default function OrderCard({
  order,
  href,
}: {
  order: Order;
  href?: string;
}) {
  return (
    <Link
      href={href ?? `/app/orders/${order.id}`}
      className="card-link block p-4"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">
          {order.title || order.categoryName || `سفارش #${order.id}`}
        </span>
        <StatusBadge status={order.status} />
      </div>
      <p className="mb-3 line-clamp-2 text-xs leading-5 text-muted">
        {order.description || "بدون توضیح"}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>{faDate(order.createdAt)}</span>
        <div className="flex items-center gap-3">
          {order.amount > 0 && (
            <span className="font-medium text-ink">{money(order.amount)}</span>
          )}
          <span>#{order.id}</span>
        </div>
      </div>
    </Link>
  );
}
