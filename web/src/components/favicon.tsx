"use client";

import { useState } from "react";
import { faviconUrl } from "@/lib/sources";

export function Favicon({ domain, size = 18 }: { domain: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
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
      src={faviconUrl(domain)}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-full bg-raised"
      onError={() => setFailed(true)}
    />
  );
}
