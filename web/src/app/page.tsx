import Link from "next/link";
import { YbotLogo } from "@/components/logo";
import { WelcomeMascots } from "@/components/mascot";
import { t } from "@/lib/i18n";

export default function WelcomePage() {
  const lang = "ru";
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-ink px-6 text-center">
      <WelcomeMascots />
      <div className="relative z-10 mt-24 flex flex-col items-center rounded-3xl bg-black/40 px-4 py-3">
        <YbotLogo size={72} />
        <h1 className="mt-4 text-[44px] font-semibold tracking-tight">{t(lang, "welcomeTitle")}</h1>
        <p className="mx-auto mt-3 max-w-[280px] text-[17px] leading-6 text-mute">{t(lang, "welcomeTag")}</p>
      </div>
      <div className="relative z-10 mt-auto w-full max-w-md pb-10">
        <Link
          href="/sign-in"
          className="flex h-14 items-center justify-center rounded-full bg-white text-[17px] font-medium text-black"
        >
          {t(lang, "welcomeCta")}
        </Link>
        <p className="mt-4 text-[12px] leading-5 text-mute">{t(lang, "welcomeTerms")}</p>
      </div>
    </main>
  );
}
