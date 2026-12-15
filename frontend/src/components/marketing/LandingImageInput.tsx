"use client";

import { useState } from "react";
import { api } from "@/lib/api";

export default function LandingImageInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: string | null;
  onChange: (path: string | null) => void;
}) {
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  async function upload(file?: File) {
    if (!file) return;
    setUploading(true);
    setMessage("در حال بارگذاری…");
    const body = new FormData();
    body.append("file", file);
    try {
      onChange(
        (await api.postForm<{ url: string }>("/api/admin/landing/image", body))
          .url,
      );
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تصویر بارگذاری نشد");
    } finally {
      setUploading(false);
    }
  }
  return (
    <div dir="rtl" className="af-puck-image">
      <label>
        <span>{label}</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={uploading}
          onChange={(event) => void upload(event.target.files?.[0])}
        />
      </label>
      {value && (
        <div className="flex items-center gap-2">
          <img
            src={value}
            alt=""
            width={64}
            height={48}
            className="h-12 w-16 rounded object-cover"
          />
          <button
            type="button"
            className="af-text-link"
            onClick={() => onChange(null)}
          >
            تصویر پیش‌فرض
          </button>
        </div>
      )}
      {message && <small role="status">{message}</small>}
    </div>
  );
}
