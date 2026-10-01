"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import OrderCard from "@/components/OrderCard";
import { Empty, Spinner } from "@/components/ui";
import type { Order } from "@/lib/types";

export default function HistoryPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);

  useEffect(() => {
    api.get<Order[]>("/api/orders/mine").then(setOrders).catch(() => setOrders([]));
  }, []);

  if (!orders) return <Spinner />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-black">تاریخچه سفارش‌ها</h1>
      {orders.length === 0 ? (
        <Empty text="هنوز سفارشی ثبت نکرده‌اید" />
      ) : (
        <div className="space-y-3">
          {orders.map((o) => <OrderCard key={o.id} order={o} />)}
        </div>
      )}
    </div>
  );
}
