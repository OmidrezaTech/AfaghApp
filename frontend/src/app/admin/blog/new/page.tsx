import type { Metadata } from "next";
import PostEditor from "../PostEditor";

export const metadata: Metadata = { title: "مطلب جدید | پنل مدیریت" };

/** صفحه مستقل «مطلب جدید» */
export default function NewPostPage() {
  return <PostEditor />;
}
