"use client";

import { ErrorState } from "@/components/ui";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-16">
      <ErrorState
        message="در نمایش این صفحه مشکلی پیش آمد. دوباره تلاش کنید."
        onRetry={reset}
      />
    </div>
  );
}
