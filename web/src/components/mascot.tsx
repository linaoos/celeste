import { cn } from "@/lib/utils";
import type { Bot } from "@/lib/types";

export function Mascot({
  bot,
  size = 40,
  star = false,
  className,
}: {
  bot: Pick<Bot, "accent" | "shape" | "name">;
  size?: number;
  star?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden>
        {bot.shape === "star" && (
          <path
            d="M32 6c4 10 8 14 18 16-10 3-14 8-16 18-3-10-8-14-18-16 10-3 14-8 16-18Z"
            fill={bot.accent}
          />
        )}
        {bot.shape === "kite" && (
          <path d="M32 6 56 32 32 58 8 32Z" fill={bot.accent} />
        )}
        {bot.shape === "drop" && (
          <path d="M32 6c12 14 20 22 20 32a20 20 0 1 1-40 0c0-10 8-18 20-32Z" fill={bot.accent} />
        )}
        {bot.shape === "hex" && (
          <path d="M20 8h24l12 24-12 24H20L8 32Z" fill={bot.accent} />
        )}
        <circle cx="25" cy="30" r="3.2" fill="#111" />
        <circle cx="39" cy="30" r="3.2" fill="#111" />
      </svg>
      {star && (
        <span className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full bg-[#ff9f0a] text-[9px] text-black">
          ★
        </span>
      )}
    </span>
  );
}

export function WelcomeMascots() {
  const items = [
    { accent: "#30d158", shape: "hex" as const, className: "left-[6%] top-[7%]", delay: "0s" },
    { accent: "#ff4fa3", shape: "kite" as const, className: "right-[7%] top-[9%]", delay: "0.6s" },
    { accent: "#bf5af2", shape: "drop" as const, className: "left-[5%] top-[32%]", delay: "1.1s" },
    { accent: "#c4a484", shape: "star" as const, className: "right-[6%] top-[34%]", delay: "0.3s" },
    { accent: "#ff9f0a", shape: "drop" as const, className: "left-[8%] top-[52%]", delay: "0.9s" },
    { accent: "#0a84ff", shape: "hex" as const, className: "left-[10%] bottom-[22%]", delay: "1.4s" },
    { accent: "#ff453a", shape: "kite" as const, className: "right-[8%] bottom-[24%]", delay: "0.2s" },
    { accent: "#64d2ff", shape: "star" as const, className: "right-[18%] bottom-[18%]", delay: "1.7s" },
    { accent: "#ffd60a", shape: "hex" as const, className: "left-[46%] top-[4%]", delay: "0.8s" },
  ];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {items.map((item) => (
        <div
          key={item.className}
          className={cn("floaty absolute", item.className)}
          style={{ animationDelay: item.delay }}
        >
          <Mascot bot={{ ...item, name: "" }} size={72} />
        </div>
      ))}
    </div>
  );
}
