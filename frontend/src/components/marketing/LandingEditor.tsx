"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Puck, type Config, type Data, type Field } from "@puckeditor/core";
import "@puckeditor/core/no-external.css";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/store";
import { renderLandingBlock, type LandingContext } from "./AfBlocks";
import { catalogEntries } from "@/lib/landingCatalog";
import {
  defaultProps,
  type BlockType,
  type LandingData,
  type LandingProps,
} from "@/lib/landingContent";
import LandingImageInput from "./LandingImageInput";

const labels: Record<BlockType, string> = {
  Hero: "هیرو",
  Popular: "خدمات پرطرفدار",
  Directory: "فهرست خدمات",
  Journey: "فرایند سفارش",
  Notices: "اطلاعیه‌ها",
  Guides: "آموزش و راهنما",
  Faq: "سوالات متداول",
};
const text = (label: string): Field => ({ type: "text", label });
const textarea = (label: string): Field => ({ type: "textarea", label });
const dictionary = { "header-publish": "انتشار", "label-page": "صفحه" };
type SeoFields = { seoTitle?: string; seoDescription?: string };

function editorConfig(context: LandingContext): Config {
  const choices = catalogEntries(context.categories).map((item) => ({
    label: item.name,
    value: item.id,
  }));
  const title = text("عنوان بخش");
  const description = textarea("توضیح بخش");
  const fields: Record<BlockType, Record<string, Field>> = {
    Hero: {
      kicker: text("عبارت بالای تیتر"),
      title: text("عنوان اصلی"),
      subtitle: text("عبارت زیر تیتر"),
      text: description,
      primaryLabel: text("دکمه شروع سفارش"),
      secondaryLabel: text("دکمه پیگیری"),
      image: {
        type: "custom",
        label: "تصویر هیرو",
        render: ({ value, onChange }) => (
          <LandingImageInput
            label="تصویر هیرو"
            value={value}
            onChange={onChange}
          />
        ),
      },
      imageAlt: text("متن جایگزین تصویر"),
    },
    Popular: {
      title,
      featured: {
        type: "array",
        label: "انتخاب و ترتیب خدمات پرطرفدار",
        arrayFields: {
          serviceId: { type: "select", label: "خدمت", options: choices },
        },
        defaultItemProps: { serviceId: choices[0]?.value },
        getItemSummary: (item) =>
          choices.find((choice) => choice.value === item.serviceId)?.label ??
          "انتخاب خدمت",
      },
    },
    Directory: { title, text: description },
    Journey: {
      title,
      text: description,
      steps: {
        type: "array",
        label: "مراحل سفارش",
        arrayFields: { title, text: description },
        getItemSummary: (item) => item.title || "مرحله سفارش",
      },
    },
    Notices: { title },
    Guides: { title },
    Faq: {
      title,
      text: description,
      questions: {
        type: "array",
        label: "پرسش‌ها و پاسخ‌ها",
        arrayFields: { q: text("سوال"), a: textarea("پاسخ") },
        getItemSummary: (item) => item.q || "سوال",
      },
    },
  };
  const components: Config["components"] = {};
  for (const type of Object.keys(labels) as BlockType[]) {
    const { id: _id, ...defaults } = defaultProps(type);
    components[type] = {
      label: labels[type],
      fields: fields[type],
      defaultProps: defaults,
      permissions: {
        duplicate: false,
        ...(type === "Hero" ? { delete: false } : {}),
      },
      render: (props) =>
        renderLandingBlock(type, props as LandingProps, context),
    };
  }
  return {
    components,
    root: {
      fields: {
        seoTitle: text("عنوان سئو"),
        seoDescription: textarea("توضیح سئو"),
      },
      render: ({ children }: { children: ReactNode }) => (
        <div dir="rtl" className="af-public af-puck-canvas">
          {children}
        </div>
      ),
    },
  };
}

export default function LandingEditor({
  data,
  context,
}: {
  data: LandingData;
  context: LandingContext;
}) {
  const user = useAuth((state) => state.user);
  const config = useMemo(() => editorConfig(context), [context]);
  const busy = useRef(false);
  const [message, setMessage] = useState("");
  async function publish(next: Data) {
    if (busy.current) return;
    const types = next.content.map((block) => block.type);
    if (!types.includes("Hero") || new Set(types).size !== types.length) {
      setMessage(
        "صفحه باید یک هیرو داشته باشد. هر بخش را فقط یک بار قرار دهید.",
      );
      return;
    }
    busy.current = true;
    setMessage("در حال انتشار…");
    try {
      const { seoTitle, seoDescription } = (next.root.props ?? {}) as SeoFields;
      await api.put("/api/admin/landing", {
        root: { props: { seoTitle, seoDescription } },
        content: next.content,
      });
      setMessage("تغییرات منتشر شد و در صفحهٔ اصلی قابل مشاهده است.");
    } catch (error) {
      setMessage(
        error instanceof ApiError && error.status === 422
          ? "برخی فیلدها کامل نیستند یا از طول مجاز بیشترند."
          : error instanceof Error
            ? error.message
            : "انتشار انجام نشد",
      );
    } finally {
      busy.current = false;
    }
  }
  if (!user) return <p>در حال بررسی ورود…</p>;
  if (user.role !== "admin")
    return <p role="alert">ویرایش صفحهٔ اصلی فقط برای مالک آفاق فعال است.</p>;
  return (
    <div className="af-editor" dir="rtl">
      <header>
        <div>
          <h1>ویرایش صفحهٔ اصلی</h1>
          <p>
            بخش‌ها را جابه‌جا کن، متن و تصویر را تغییر بده و نسخهٔ جدید را منتشر
            کن.
          </p>
        </div>
        <Link href="/" target="_blank" className="af-btn af-btn-outline">
          دیدن صفحهٔ منتشرشده
        </Link>
      </header>
      <p className="af-editor-status" role="status">
        {message}
      </p>
      <div dir="ltr">
        <Puck
          config={config}
          data={data as Data}
          onPublish={publish}
          dictionary={dictionary}
          headerTitle="صفحهٔ اصلی آفاق"
          viewports={[
            { width: "100%", label: "دسکتاپ" },
            { width: 768, height: 900, label: "تبلت" },
            { width: 390, height: 850, label: "موبایل" },
          ]}
        />
      </div>
    </div>
  );
}
