import { cn } from "@/lib/utils";

export function YbotLogo({ size = 40, className }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/ybot-logo.svg"
      alt="Ybot"
      width={size}
      height={size}
      className={cn("rounded-[22%] shadow-[0_0_24px_rgba(58,160,255,0.35)]", className)}
    />
  );
}
