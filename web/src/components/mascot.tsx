"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { mascotAccent, type Bot, type MascotId } from "@/lib/types";
import { cn } from "@/lib/utils";

export type MascotMood = "idle" | "thinking" | "listening";

export function Mascot({
  bot,
  size = 40,
  mood = "idle",
  className,
  onTap,
}: {
  bot: Pick<Bot, "mascot" | "name">;
  size?: number;
  mood?: MascotMood;
  className?: string;
  onTap?: () => void;
}) {
  const reduce = useReducedMotion();
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    if (reduce) return;
    let timer = 0;
    const loop = () => {
      timer = window.setTimeout(() => {
        setBlink(true);
        window.setTimeout(() => setBlink(false), 120);
        loop();
      }, 2800 + Math.random() * 2200);
    };
    loop();
    return () => window.clearTimeout(timer);
  }, [reduce]);

  const glow = mascotAccent[bot.mascot];
  const id = bot.mascot;

  return (
    <motion.div
      role="img"
      aria-label={bot.name}
      onClick={onTap}
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
      animate={
        reduce
          ? undefined
          : mood === "thinking"
            ? { scale: [1, 1.035, 1] }
            : mood === "listening"
              ? { y: [0, -2, 0], rotate: [-2.5, 2.5, -2.5] }
              : { y: [0, -3, 0] }
      }
      transition={
        reduce
          ? undefined
          : { duration: mood === "listening" ? 1.1 : mood === "thinking" ? 1.4 : 3.4, repeat: Infinity, ease: "easeInOut" }
      }
      whileTap={reduce ? undefined : { scale: 0.9 }}
    >
      <motion.span
        className="absolute inset-[-10%] rounded-full blur-md"
        style={{ background: glow }}
        animate={reduce ? { opacity: mood === "thinking" ? 0.4 : 0.22 } : mood === "thinking" ? { opacity: [0.28, 0.62, 0.28] } : { opacity: 0.22 }}
        transition={reduce || mood !== "thinking" ? undefined : { duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
      />
      {mood === "listening" && !reduce && (
        <motion.span
          className="absolute inset-[-16%] rounded-full border"
          style={{ borderColor: glow }}
          animate={{ scale: [1, 1.16], opacity: [0.65, 0] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        />
      )}
      <motion.span
        className="relative block h-full w-full"
        animate={reduce ? undefined : { scaleY: blink ? 0.94 : 1 }}
        transition={{ duration: 0.08 }}
      >
        <picture>
          <source
            type="image/webp"
            srcSet={`/mascots/${id}-64.webp 64w, /mascots/${id}-128.webp 128w, /mascots/${id}.webp 512w`}
            sizes={`${size}px`}
          />
          <img
            src={`/mascots/${id}.png`}
            srcSet={`/mascots/${id}-64.png 64w, /mascots/${id}-128.png 128w, /mascots/${id}.png 512w`}
            sizes={`${size}px`}
            alt=""
            width={size}
            height={size}
            draggable={false}
            className="h-full w-full object-contain"
          />
        </picture>
      </motion.span>
    </motion.div>
  );
}

const welcomeCast: Array<{ mascot: MascotId; name: string; className: string; size: number }> = [
  { mascot: "celeste", name: "Celeste", className: "left-[5%] top-[7%]", size: 96 },
  { mascot: "mira", name: "Mira", className: "right-[6%] top-[9%]", size: 90 },
  { mascot: "nova", name: "Nova", className: "left-[4%] top-[46%]", size: 74 },
  { mascot: "sol", name: "Sol", className: "right-[4%] top-[48%]", size: 78 },
  { mascot: "luna", name: "Luna", className: "left-[12%] bottom-[24%]", size: 76 },
  { mascot: "vega", name: "Vega", className: "right-[10%] bottom-[22%]", size: 84 },
];

export function WelcomeMascots() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const update = () => setWide(window.innerWidth >= 900);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {welcomeCast.map((item) => (
        <div key={item.mascot} className={cn("absolute", item.className)}>
          <Mascot bot={{ mascot: item.mascot, name: item.name }} size={wide ? Math.round(item.size * 1.45) : item.size} />
        </div>
      ))}
    </div>
  );
}
