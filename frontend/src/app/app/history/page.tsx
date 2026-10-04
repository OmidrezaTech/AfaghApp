"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import OrderCard from "@/components/OrderCard";
import { Empty, Spinner, ErrorState } from "@/components/ui";
import type { Order } from "@/lib/types";

export default function HistoryPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);

  const [error, setError] = useState("");
  const load = () => {
    setError("");
    api
      .get<Order[]>("/api/orders/mine")
      .then(setOrders)
      .catch((e) => {
        setError(e.message);
        setOrders([]);
      });
  };
  useEffect(load, []);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!orders) return <Spinner />;

  return (
    <div className="space-y-4">
      <h1 className="page-title ">تاریخچه سفارش‌ها</h1>
      {orders.length === 0 ? (
        <Empty text="هنوز سفارشی ثبت نکرده‌اید" />
      ) : (
        <div className="space-y-3">
          {orders.map((o) => (
            <OrderCard key={o.id} order={o} />
          ))}
        </div>
      )}
    </div>
  );
}
