"use client";

import Icon from "@/components/Icon";
import type { Order } from "@/lib/types";

/** Shared request summary for operators and institute managers. */
export default function RequestCard({
  order,
  onDecision,
}: {
  order: Order;
  onDecision: (id: number, accept: boolean) => void | Promise<void>;
}) {
  return (
    <article className="card flex flex-wrap items-center gap-4 p-4">
      <div className="min-w-0 flex-1 basis-48">
        <h3 className="mb-1 text-sm font-medium">
          {order.title || order.categoryName}{" "}
          <bdi dir="ltr" className="mr-1 text-xs font-normal text-muted">
            #{order.id}
          </bdi>
        </h3>
        <p className="line-clamp-2 text-xs leading-6 text-muted">
          {order.description}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          className="btn-primary btn-sm"
          aria-label={`قبول سفارش ${order.id}`}
          onClick={() => onDecision(order.id, true)}
        >
          <Icon name="check" size={14} />
          قبول
        </button>
        <button
          type="button"
          className="btn-ghost btn-sm"
          aria-label={`رد سفارش ${order.id}`}
          onClick={() => onDecision(order.id, false)}
        >
          <Icon name="x" size={14} />
          رد
        </button>
      </div>
    </article>
  );
}
