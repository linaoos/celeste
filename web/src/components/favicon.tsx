"use client";

import { useState } from "react";
import { faviconUrl } from "@/lib/sources";

export function Favicon({ domain, size = 18 }: { domain: string; size?: number }) {
  const [stage, setStage] = useState<"google" | "site" | "letter">("google");
  if (stage === "letter") {
    return (
      <span
        className="grid shrink-0 place-items-center rounded-full bg-raised text-[10px] font-medium uppercase text-mute"
        style={{ width: size, height: size }}
      >
        {domain.slice(0, 1) || "?"}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={stage === "google" ? faviconUrl(domain) : `https://${domain}/favicon.ico`}
      alt=""
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      className="shrink-0 rounded-full bg-raised"
      onError={() => setStage((current) => (current === "google" ? "site" : "letter"))}
    />
  );
}
