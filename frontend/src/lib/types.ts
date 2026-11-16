/** آدرس API — پیش‌فرض نسبی از طریق rewrite خود Next (بدون مشکل CORS) */
export const CLIENT_API_URL = ""; // خالی = همان دامنه فرانت (proxy)
export const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL ||
  (typeof window !== "undefined" ? window.location.origin : "");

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
  /** مبلغی که کاربر اعلام کرده (اگر ادمین اصلاح کرده باشد با amount فرق دارد) */
  declaredAmount: number;
  /** آیا ادمین مبلغ را اصلاح کرده است؟ */
  amountEdited: boolean;
  receiptUrl: string;
  /** cancelled = درخواستی که خود کاربر پیش از بررسی مالک باطل کرده است */
  status: "pending" | "approved" | "rejected" | "cancelled";
  reviewNote: string | null;
  createdAt: string | null;
}

/** کارت بانکی برای واریز به کیف پول */
export interface DepositCard {
  id: number;
  title: string;
  cardNumber: string;
  /** شماره با چهار رقم آخر پنهان — برای نمایش خلاصه */
  maskedNumber: string;
  holder: string;
  sheba: string | null;
  bankName: string | null;
  note: string | null;
  isActive: boolean;
  sortOrder: number;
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
  instituteId?: number | null;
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
  /** سهم اپراتور و کمیسیون فقط برای اپراتور/موسسه/ادمین ارسال می‌شود */
  commission?: number;
  operatorAmount?: number;
  rating: number | null;
  /** امتیازی که اپراتور به مشتری داده */
  customerRating?: number | null;
  customerRatingComment?: string;
  createdAt: string | null;
  updatedAt?: string | null;
  customerName: string | null;
  operatorName: string | null;
  customerOnline?: boolean;
  operatorOnline?: boolean;
  lastMessage?: string | null;
  lastMessageAt?: string | null;
  lastMessageSenderId?: number | null;
}

/** وضعیت‌های «فعال» که گفتگو در جریان است */
export const ACTIVE_STATUSES = ["created", "accepted", "invoiced", "paid", "in_progress", "delivered", "disputed"];
/** وضعیت‌های آرشیوی (پایان‌یافته) */
export const ARCHIVED_STATUSES = ["completed", "cancelled"];

/** اقلام فاکتور داخل پیام سیستمی چت */
export interface InvoiceMessageData {
  invoiceId: number;
  amount: number;
  items: { title: string; unitPrice: number; note?: string | null }[];
}

/** پرداخت از کیف پول داخل پیام سیستمی چت */
export interface PaymentMessageData {
  amount: number;
  kind: "wallet";
  remainingBalance: number;
}

/** درخواست پرداخت فاکتور از کیف پول (پیام داخل چت) */
export interface PaymentRequestData {
  amount: number;
  orderId: number;
}

/** نظر/بازخورد ثبت‌شده به‌صورت پیام در چت */
export interface RatingMessageData {
  rating: number;
  comment: string;
  /** چه کسی نظر را ثبت کرده است */
  by: "customer" | "operator";
}

/** آزادسازی پول به اپراتور (پیام داخل چت) */
export interface ReleaseMessageData {
  operatorAmount: number;
  commission: number;
}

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
  /** داده ساختاریافته پیام سیستمی (فاکتور/پرداخت/نظر/آزادسازی پول) */
  data?:
    | InvoiceMessageData
    | PaymentMessageData
    | PaymentRequestData
    | RatingMessageData
    | ReleaseMessageData
    | Record<string, unknown>
    | null;
  /** وضعیت ریویو مدرک: none | pending | approved | rejected */
  reviewStatus: "none" | "pending" | "approved" | "rejected";
  /** توضیح اپراتور هنگام تایید یا رد مدرک */
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string | null;
}

export const REVIEW_FA: Record<ChatMessage["reviewStatus"], string> = {
  none: "",
  pending: "در انتظار بررسی",
  approved: "تایید شده",
  rejected: "رد شده",
};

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

/** عددهای ورودی مالی را با جداکنندهٔ سه‌رقمی و رقم‌های لاتین نمایش می‌دهد. */
export function numericDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/\D/g, "");
}

export function formatThousands(value: string | number): string {
  const digits = numericDigits(String(value));
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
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
