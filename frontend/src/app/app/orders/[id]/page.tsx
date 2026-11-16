"use client";

import { useParams } from "next/navigation";
import ConversationWorkspace from "@/components/messenger/ConversationWorkspace";

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <ConversationWorkspace initialOrderId={Number(id)} />;
}
