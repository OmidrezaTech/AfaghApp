import { apiOrigin } from "./config";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class ConnectionError extends Error {
  constructor() {
    super("ارتباط با سرور برقرار نشد.");
    this.name = "ConnectionError";
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE" | "PUT";
  body?: Record<string, unknown> | FormData;
  token?: string;
  operationId?: string;
  signal?: AbortSignal;
};

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!apiOrigin) throw new Error("نشانی سرور برای این نسخه تنظیم نشده است.");
  if (!path.startsWith("/api/")) throw new Error("مسیر سرویس نامعتبر است.");

  const url = new URL(path, apiOrigin);
  if (url.origin !== apiOrigin || !url.pathname.startsWith("/api/")) {
    throw new Error("مسیر سرویس نامعتبر است.");
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.operationId) headers["Idempotency-Key"] = options.operationId;
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body: string | FormData | undefined;
  if (options.body instanceof FormData) {
    body = options.body;
  } else if (options.body) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = setTimeout(abort, 20_000);
  if (options.signal?.aborted) abort();
  options.signal?.addEventListener("abort", abort);
  try {
    let response: Response;
    let payload: unknown;
    try {
      response = await fetch(url.href, {
        method: options.method ?? "GET",
        headers,
        body,
        signal: controller.signal,
      });
      if (response.status !== 204) payload = await response.json().catch(() => undefined);
    } catch {
      throw new ConnectionError();
    }

    if (!response.ok) {
      const detail = payload && typeof payload === "object" && "detail" in payload ? payload.detail : null;
      const retryAfter = Number(response.headers.get("Retry-After"));
      const message = response.status >= 500
        ? "سرویس فعلاً در دسترس نیست."
        : typeof detail === "string" ? detail.slice(0, 300) : "سرور درخواست را نپذیرفت.";
      throw new ApiError(response.status, message, retryAfter > 0 && Number.isFinite(retryAfter) ? retryAfter : null);
    }
    if (payload === undefined && response.status !== 204) throw new Error("پاسخ سرور نامعتبر بود.");
    return payload as T;
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abort);
  }
}
