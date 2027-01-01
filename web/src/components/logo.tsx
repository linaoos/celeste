"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

export function YbotLogo({ size = 40, className }: { size?: number; className?: string }) {
  const gradientId = useId().replace(/:/g, "");
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      role="img"
      aria-label="Ybot"
      className={cn("shrink-0 rounded-[22%] shadow-[0_0_24px_rgba(58,160,255,0.35)]", className)}
    >
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="128" y1="48" x2="128" y2="208">
          <stop offset="0" stopColor="#9ad4ff" />
          <stop offset="1" stopColor="#2f8dff" />
        </linearGradient>
      </defs>
      <rect width="256" height="256" rx="56" fill="#0b0d12" />
      <g fill="none" stroke={`url(#${gradientId})`} strokeWidth="30" strokeLinecap="round" strokeLinejoin="round">
        <path d="M70 64c16 30 36 52 58 66" />
        <path d="M186 64c-16 30-36 52-58 66" />
        <path d="M128 128v68" />
      </g>
    </svg>
  );
}
