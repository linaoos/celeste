"use client";

import { t, type Lang } from "@/lib/i18n";

export function ApprovalCard({
  lang,
  text,
  resolved,
  onResolve,
}: {
  lang: Lang;
  text: string;
  resolved?: "approved" | "rejected" | null;
  onResolve: (approved: boolean) => void;
}) {
  return (
    <article className="rounded-[22px] bg-panel p-4" data-testid="approval-card">
      <p className="text-[16px]">{text}</p>
      {resolved ? (
        <p className="mt-3 text-[14px] text-mute" data-testid="approval-resolved">
          {resolved === "approved" ? t(lang, "approved") : t(lang, "rejected")}
        </p>
      ) : (
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            data-testid="reject-approval"
            onClick={() => onResolve(false)}
            className="rounded-full bg-raised px-4 py-2 text-[14px]"
          >
            {t(lang, "reject")}
          </button>
          <button
            type="button"
            data-testid="approve-approval"
            onClick={() => onResolve(true)}
            className="rounded-full bg-white px-4 py-2 text-[14px] font-medium text-black"
          >
            {t(lang, "approve")}
          </button>
        </div>
      )}
    </article>
  );
}
