"use client";

import { ChevronDown, Globe, Image as ImageIcon, Search, Wrench } from "lucide-react";
import { useState } from "react";
import MetaBalls from "@/components/MetaBalls";
import { t, type Lang } from "@/lib/i18n";

export type WorkStep = {
  id: string;
  kind: string;
  label: string;
  detail?: string;
  durationMs?: number;
};

export type WorkState = "thinking" | "search" | "read" | "draw" | "write" | "approval" | "done";

const speedFor: Record<WorkState, number> = {
  thinking: 0.22,
  search: 0.85,
  read: 0.8,
  draw: 0.9,
  write: 0.5,
  approval: 0.12,
  done: 0.08,
};

export function WorkTrace({
  lang,
  accent,
  state,
  label,
  steps,
  compact = false,
}: {
  lang: Lang;
  accent: string;
  state: WorkState;
  label: string;
  steps: WorkStep[];
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <div className="max-w-[92%]" data-testid="work-trace" data-state={state}>
      <button
        type="button"
        className="flex items-center gap-2 text-left"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        data-testid="work-trace-toggle"
      >
        <span className="block h-8 w-8 shrink-0 overflow-hidden rounded-full">
          <MetaBalls
            color={accent}
            cursorBallColor={accent}
            speed={reduce ? 0 : speedFor[state]}
            ballCount={5}
            animationSize={7.2}
            clumpFactor={0.92}
            cursorBallSize={1.05}
            enableMouseInteraction={false}
            enableTransparency
            clickBurst={false}
            intro={false}
            paused={reduce || state === "done"}
            dpr={1.25}
            motion={state === "approval" ? "lava" : "drift"}
          />
        </span>
        <span className="text-[14px]" style={{ color: accent }}>{compact ? t(lang, "workTrace") : label}</span>
        <ChevronDown size={16} className={`text-mute transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ol className="mt-2 space-y-1.5 pl-10" data-testid="work-trace-history">
          {steps.length === 0 && <li className="text-[13px] text-mute">{label}</li>}
          {steps.map((step) => (
            <li key={step.id} className="flex items-start gap-2 text-[13px] text-mute">
              {step.kind === "search" ? <Search size={14} /> : step.kind === "read" ? <Globe size={14} /> : step.kind === "draw" ? <ImageIcon size={14} /> : <Wrench size={14} />}
              <span>
                {step.label}
                {step.detail ? ` · ${step.detail}` : ""}
                {typeof step.durationMs === "number" ? ` · ${(step.durationMs / 1000).toFixed(1)} с` : ""}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
