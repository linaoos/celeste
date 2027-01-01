"use client";

import { motion, useReducedMotion } from "motion/react";
import { t, type Lang } from "@/lib/i18n";
import type { Question } from "@/lib/types";

export function QuestionCard({
  lang,
  question,
  onPick,
  onClose,
}: {
  lang: Lang;
  question: Question;
  onPick: (value: string) => void;
  onClose?: () => void;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-[22px] bg-panel p-4 shadow-[0_0_0_1px_rgba(255,255,255,0.04)]"
    >
      <div className="mb-3 flex items-start gap-3">
        <p className="flex-1 text-[17px] font-semibold leading-6">{question.title}</p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="grid h-7 w-7 place-items-center rounded-full text-mute hover:bg-raised"
            aria-label={t(lang, "close")}
          >
            ×
          </button>
        )}
      </div>
      <div className="flex flex-col gap-2">
        {question.options.map((option, index) => {
          const other = option === t(lang, "other") || option === "Другое" || option === "Other";
          return (
            <motion.button
              key={option}
              type="button"
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: reduce ? 0 : index * 0.04 }}
              whileTap={reduce ? undefined : { scale: 0.98 }}
              onClick={() => onPick(option)}
              className="flex items-center gap-3 rounded-2xl px-1 py-1.5 text-left hover:bg-raised/70"
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-raised text-[12px] font-semibold text-mute">
                {String.fromCharCode(65 + index)}
              </span>
              <span className={other ? "text-[16px] text-mute" : "text-[16px]"}>{option}</span>
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
}
