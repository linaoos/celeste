"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

export function BackButton({
  fallback = "/chat",
  onBack,
}: {
  fallback?: string;
  onBack?: () => void;
}) {
  const router = useRouter();

  return (
    <button
      type="button"
      aria-label="Назад"
      data-testid="back-button"
      className="grid h-10 w-10 place-items-center rounded-full bg-panel"
      onClick={() => {
        if (onBack) {
          onBack();
          return;
        }
        const idx = window.history.state?.idx;
        const canGoBack = typeof idx === "number" ? idx > 0 : window.history.length > 1;
        if (canGoBack) router.back();
        else router.push(fallback);
      }}
    >
      <ArrowLeft size={18} />
    </button>
  );
}
