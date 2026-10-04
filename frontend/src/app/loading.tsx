import { Spinner } from "@/components/ui";

export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-12">
      <Spinner label="در حال آماده‌سازی صفحه..." />
    </div>
  );
}
