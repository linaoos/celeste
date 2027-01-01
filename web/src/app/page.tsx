import Link from "next/link";
import CrystalizedBall from "@/components/CrystalizedBall";
import { t } from "@/lib/i18n";

export default function WelcomePage() {
  const lang = "ru";
  return (
    <main className="relative flex h-dvh flex-col items-center overflow-hidden bg-ink px-6 pb-[max(24px,var(--safe-bottom))] pt-[max(16px,var(--safe-top))] text-center">
      <div className="relative z-10 mt-6 h-[220px] w-[220px]" data-testid="welcome-orb">
        <CrystalizedBall color="#6d7cff" size={0.92} particleCount={2800} speed={0.7} dpr={1.5} interactive />
      </div>
      <div className="relative z-10 mt-4 flex flex-col items-center">
        <h1 className="text-[44px] font-semibold tracking-tight">{t(lang, "welcomeTitle")}</h1>
        <p className="mx-auto mt-3 max-w-[280px] text-[17px] leading-6 text-mute">{t(lang, "welcomeTag")}</p>
      </div>
      <div className="relative z-10 mt-auto w-full max-w-md">
        <Link
          href="/sign-in"
          className="flex h-14 items-center justify-center rounded-full bg-white text-[17px] font-medium text-black"
        >
          {t(lang, "welcomeCta")}
        </Link>
        <p className="mx-auto mt-4 max-w-[340px] text-[12px] leading-5 text-mute">
          Продолжая, вы соглашаетесь с условиями
          <br />
          использования Ybot и политикой конфиденциальности.
        </p>
      </div>
    </main>
  );
}
