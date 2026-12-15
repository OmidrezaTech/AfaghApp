import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PostEditor from "../PostEditor";

export const metadata: Metadata = { title: "ویرایش مطلب | پنل مدیریت" };

/** صفحه مستقل ویرایش یک مطلب */
export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: routeId } = await params;
  const id = Number(routeId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <PostEditor postId={id} />;
}
