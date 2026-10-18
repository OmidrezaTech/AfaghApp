"use client";

import { useParams } from "next/navigation";
import OrderConversation from "@/components/OrderConversation";

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <OrderConversation orderId={Number(id)} />;
}
