"use client";

import {
  Cloud,
  Heart,
  Leaf,
  Moon,
  Sparkles,
  Star,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Bot } from "@/lib/types";

const icons: Record<Bot["icon"], LucideIcon> = {
  sparkles: Sparkles,
  star: Star,
  moon: Moon,
  heart: Heart,
  zap: Zap,
  leaf: Leaf,
};

export function Mascot({
  bot,
  size = 40,
  star = false,
  className,
}: {
  bot: Pick<Bot, "accent" | "icon" | "name">;
  size?: number;
  star?: boolean;
  className?: string;
}) {
  const Icon = icons[bot.icon] ?? Sparkles;
  return (
    <span className={cn("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      <span
        className="grid h-full w-full place-items-center rounded-[32%] text-white"
        style={{ background: bot.accent }}
      >
        <Icon size={Math.round(size * 0.48)} strokeWidth={2.2} />
      </span>
      <span className="absolute left-[28%] top-[38%] h-[10%] w-[10%] rounded-full bg-black/80" />
      <span className="absolute right-[28%] top-[38%] h-[10%] w-[10%] rounded-full bg-black/80" />
      {star && (
        <span className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full bg-[#ff9f0a] text-black">
          <Star size={10} fill="currentColor" />
        </span>
      )}
    </span>
  );
}

const welcomeBlobs: Array<{
  icon: LucideIcon;
  color: string;
  className: string;
  delay: string;
  size: number;
}> = [
  { icon: Cloud, color: "#30d158", className: "left-[6%] top-[8%]", delay: "0s", size: 76 },
  { icon: Heart, color: "#ff4fa3", className: "right-[8%] top-[10%]", delay: "0.5s", size: 70 },
  { icon: Moon, color: "#bf5af2", className: "left-[5%] top-[32%]", delay: "1s", size: 64 },
  { icon: Star, color: "#c4a484", className: "right-[6%] top-[34%]", delay: "0.2s", size: 62 },
  { icon: Zap, color: "#ff9f0a", className: "left-[8%] top-[54%]", delay: "0.8s", size: 68 },
  { icon: Leaf, color: "#0a84ff", className: "left-[12%] bottom-[22%]", delay: "1.3s", size: 66 },
  { icon: Sparkles, color: "#ff453a", className: "right-[9%] bottom-[24%]", delay: "0.4s", size: 72 },
  { icon: Star, color: "#64d2ff", className: "right-[20%] bottom-[16%]", delay: "1.6s", size: 48 },
];

export function WelcomeMascots() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {welcomeBlobs.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.className}
            className={cn("floaty absolute", item.className)}
            style={{ animationDelay: item.delay }}
          >
            <span
              className="relative grid place-items-center rounded-[34%] text-white shadow-lg"
              style={{ width: item.size, height: item.size, background: item.color }}
            >
              <Icon size={Math.round(item.size * 0.42)} />
              <span className="absolute left-[30%] top-[40%] h-1.5 w-1.5 rounded-full bg-black/75" />
              <span className="absolute right-[30%] top-[40%] h-1.5 w-1.5 rounded-full bg-black/75" />
            </span>
          </div>
        );
      })}
    </div>
  );
}
