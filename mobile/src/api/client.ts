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

async function receive<T>(
  path: string, options: RequestOptions, accept: string,
  read: (response: Response) => Promise<T>, fetcher: typeof fetch = fetch,
): Promise<T> {
  if (!apiOrigin) throw new Error("نشانی سرور برای این نسخه تنظیم نشده است.");
  if (!path.startsWith("/api/")) throw new Error("مسیر سرویس نامعتبر است.");

  const url = new URL(path, apiOrigin);
  if (url.origin !== apiOrigin || !url.pathname.startsWith("/api/")) {
    throw new Error("مسیر سرویس نامعتبر است.");
  }

  const headers: Record<string, string> = { Accept: accept };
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
    try {
      response = await fetcher(url.href, {
        method: options.method ?? "GET",
        headers,
        body,
        signal: controller.signal,
        redirect: "error",
      });
    } catch {
      throw new ConnectionError();
    }

    if (!response.ok) {
      const payload: unknown = await response.json().catch(() => undefined);
      const detail = payload && typeof payload === "object" && "detail" in payload ? payload.detail : null;
      const retryAfter = Number(response.headers.get("Retry-After"));
      const message = response.status >= 500
        ? "سرویس فعلاً در دسترس نیست."
        : typeof detail === "string" ? detail.slice(0, 300) : "سرور درخواست را نپذیرفت.";
      throw new ApiError(response.status, message, retryAfter > 0 && Number.isFinite(retryAfter) ? retryAfter : null);
    }
    return await read(response);
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abort);
  }
}

export function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return receive(path, options, "application/json", async (response) => {
    if (response.status === 204) return undefined as T;
    return response.json().catch(() => { throw new Error("پاسخ سرور نامعتبر بود."); }) as Promise<T>;
  });
}

const privateImageTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const maxPrivateImageBytes = 20 * 1024 * 1024;

export async function requestPrivateImage(path: string, token: string, signal?: AbortSignal) {
  if (!path.startsWith("/api/mobile/files/")) throw new Error("مسیر فایل نامعتبر است.");
  const { fetch: nativeFetch } = await import("expo/fetch");
  return receive(path, { token, signal }, "image/*", async (response) => {
    const mimeType = response.headers.get("Content-Type")?.split(";")[0] ?? "";
    if (!privateImageTypes.has(mimeType)) throw new Error("قالب تصویر پشتیبانی نمی‌شود.");
    const length = Number(response.headers.get("Content-Length"));
    if (length > maxPrivateImageBytes) throw new Error("فایل برای ذخیره در برنامه بزرگ است.");
    const reader = response.body?.getReader();
    if (!reader) throw new Error("فایل در دسترس نیست.");
    const chunks: string[] = [];
    let received = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.byteLength;
        if (received > maxPrivateImageBytes) throw new Error("فایل برای ذخیره در برنامه بزرگ است.");
        for (let offset = 0; offset < value.length; offset += 8192) {
          chunks.push(String.fromCharCode(...value.subarray(offset, offset + 8192)));
        }
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    return { mimeType, base64: globalThis.btoa(chunks.join("")) };
  }, nativeFetch);
}
