/** آدرس API — پیش‌فرض نسبی از طریق rewrite خود Next (بدون مشکل CORS) */
export const CLIENT_API_URL = ""; // خالی = همان دامنه فرانت (proxy)
export const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:8000";

export type Role =
  | "customer"
  | "operator"
  | "institute_manager"
  | "support"
  | "admin";

export interface User {
  id: number;
  phone: string;
  fullName: string;
  role: Role;
  status: "pending" | "active" | "suspended" | "rejected";
  isOnline: boolean;
  avgRating: number;
  ratingCount: number;
  instituteId: number | null;
  sheba: string | null;
  email?: string | null;
  birthDate?: string | null;
  nationalId?: string | null;
  address?: string;
  postalCode?: string;
  avatarUrl?: string | null;
  profileComplete?: boolean;
  permissions?: Record<string, boolean>;
}

export interface WalletTx {
  id: number;
  kind: string;
  amount: number;
  description: string;
  orderId: number | null;
  createdAt: string | null;
}

export interface WalletInfo {
  role: string;
  balance: number;
  sheba: string | null;
  hasPendingSettlement: boolean;
  pendingSettlementAmount: number;
  transactions: WalletTx[];
}

export interface WalletCharge {
  id: number;
  amount: number;
  receiptUrl: string;
  status: "pending" | "approved" | "rejected";
  reviewNote: string | null;
  createdAt: string | null;
}

export const WALLET_KIND_FA: Record<string, string> = {
  wallet_charge: "شارژ کیف پول",
  wallet_payment: "پرداخت سفارش",
  wallet_refund: "برگشت وجه",
  operator_credit: "آزادسازی سفارش",
  settlement: "تسویه حساب",
  escrow: "صندوق امانی",
  commission: "کمیسیون پلتفرم",
  refund: "برگشت وجه",
};

export interface Order {
  id: number;
  customerId: number;
  operatorId: number | null;
  categoryId?: number;
  serviceTypeId?: number | null;
  serviceTypeName?: string | null;
  categoryName: string | null;
  title: string;
  description: string;
  location: string | null;
  attachmentUrl: string | null;
  status: string;
  amount: number;
  commission: number;
  operatorAmount: number;
  rating: number | null;
  createdAt: string | null;
  updatedAt?: string | null;
  customerName: string | null;
  operatorName: string | null;
  customerOnline?: boolean;
  operatorOnline?: boolean;
}

/** وضعیت‌های «فعال» که گفتگو در جریان است */
export const ACTIVE_STATUSES = ["created", "accepted", "invoiced", "paid", "in_progress", "delivered", "disputed"];
/** وضعیت‌های آرشیوی (پایان‌یافته) */
export const ARCHIVED_STATUSES = ["completed", "cancelled"];

export interface ChatMessage {
  id: number;
  conversationId: number;
  senderId: number;
  body: string;
  /** عنوان پیام (مثلاً برچسب قلم بانک مدارک) */
  title: string | null;
  /** منبع/دسته پیام (مثلاً «بانک مدارک · اطلاعات هویتی») */
  meta: string | null;
  fileUrl: string | null;
  fileName: string | null;
  kind: string;
  createdAt: string | null;
}

export const ORDER_STATUS_FA: Record<string, string> = {
  created: "ثبت شد",
  accepted: "اپراتور قبول کرد",
  invoiced: "فاکتور صادر شد",
  paid: "پرداخت تایید شد",
  in_progress: "در حال انجام",
  delivered: "تحویل داده شد",
  completed: "تکمیل شد",
  disputed: "در جریان داوری",
  cancelled: "لغو شد",
};

export const ORDER_STEPS = [
  "created",
  "accepted",
  "invoiced",
  "paid",
  "delivered",
  "completed",
];

export function money(n: number | null | undefined): string {
  if (n == null) return "—";
  return new Intl.NumberFormat("fa-IR").format(n) + " تومان";
}

export function faDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
