export type Order = {
  id: number;
  customerId: number;
  operatorId: number | null;
  title: string;
  description?: string;
  status: string;
  amount?: number;
  createdAt: string | null;
  operatorName?: string | null;
  customerName?: string | null;
  operatorOnline?: boolean;
  customerOnline?: boolean;
  operatorAmount?: number | null;
  serviceTypeId?: number | null;
};

export type Message = {
  id: number;
  senderId: number;
  body: string;
  kind: string;
  createdAt: string | null;
};

export type Invoice = {
  id: number;
  amount: number;
  note?: string | null;
  items: { id: number; serviceItemId: number; title: string; unitPrice: number; quantity: number; total: number; note?: string | null }[];
};

export const statusLabel: Record<string, string> = {
  created: "ثبت‌شده",
  accepted: "پذیرفته‌شده",
  invoiced: "دارای فاکتور",
  paid: "پرداخت‌شده",
  in_progress: "در حال انجام",
  delivered: "تحویل داده شد",
  completed: "تکمیل‌شده",
  disputed: "در جریان داوری",
  cancelled: "لغوشده",
};

export const archived = new Set(["completed", "cancelled"]);
export const chatLocked = new Set(["delivered", "completed", "disputed", "cancelled"]);

export function orderSummary(row: Order): Order {
  return {
    id: row.id, customerId: row.customerId, operatorId: row.operatorId,
    title: row.title, status: row.status, createdAt: row.createdAt,
  };
}

export function messageHistory(rows: Message[]): Message[] {
  const messages = new Map<number, Message>();
  for (const { id, senderId, body, kind, createdAt } of rows) {
    messages.set(id, { id, senderId, body: kind === "file" ? "" : body, kind, createdAt });
  }
  return [...messages.values()].sort((previous, next) => previous.id - next.id).slice(-200);
}
