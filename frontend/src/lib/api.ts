"use client";

import { CLIENT_API_URL } from "./types";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("afagh_token");
}

export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem("afagh_token", token);
  else localStorage.removeItem("afagh_token");
}

export class ApiError extends Error {
  status: number;
  retryAfter: number | null;
  constructor(status: number, message: string, retryAfter: number | null = null) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

async function request<T>(
  path: string,
  opts: { method?: string; json?: unknown; form?: FormData } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (opts.form) {
    body = opts.form;
  } else if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.json);
  }

  const res = await fetch(`${CLIENT_API_URL}${path}`, {
    method: opts.method || (body ? "POST" : "GET"),
    headers,
    body,
  });

  if (!res.ok) {
    let detail = "خطای نامشخص";
    try {
      const data = await res.json();
      if (typeof data.detail === "string") {
        detail = data.detail;
      } else if (Array.isArray(data.detail)) {
        detail = data.detail.map((item: { msg?: string }) => item?.msg || "مقدار ورودی معتبر نیست").join("؛ ");
      }
    } catch {
      /* ignore */
    }
    const retryAfterHeader = Number(res.headers.get("Retry-After"));
    throw new ApiError(
      res.status,
      detail,
      Number.isFinite(retryAfterHeader) && retryAfterHeader > 0
        ? retryAfterHeader
        : null,
    );
  }
  return res.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, json?: unknown) =>
    request<T>(path, { method: "POST", json }),
  postForm: <T>(path: string, form: FormData) =>
    request<T>(path, { method: "POST", form }),
  patch: <T>(path: string, json?: unknown) =>
    request<T>(path, { method: "PATCH", json }),
  put: <T>(path: string, json?: unknown) =>
    request<T>(path, { method: "PUT", json }),
  del: <T>(path: string, json?: unknown) =>
    request<T>(path, { method: "DELETE", json }),
};

export function fileUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  if (u.startsWith("http")) return u;
  return `${CLIENT_API_URL}${u}`; // نسبی — از پروکسی Next رد می‌شود
}
