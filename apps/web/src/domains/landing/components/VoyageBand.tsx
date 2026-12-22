"use client";

import { useReveal } from "../hooks/use-reveal";
import { useVoyageReveal } from "../hooks/use-voyage-reveal";

const WORDS: { text: string; accent?: boolean; glued?: boolean }[] = [
  { text: "그대의" },
  { text: "항해" },
  { text: "위에" },
  { text: "낭만", accent: true },
  { text: "의", glued: true },
  { text: "돛을" },
  { text: "올리며" },
];

export function VoyageBand({ reducedMotion }: Readonly<{ reducedMotion: boolean }>) {
  const { containerRef, litCount } = useVoyageReveal(WORDS.length, reducedMotion);
  const { ref: subRef, inView: subInView } = useReveal<HTMLParagraphElement>();

  return (
    <div className="relative overflow-hidden border-y border-bp-line bg-bp-card py-[120px] max-[980px]:py-20">
      <div className="relative mx-auto max-w-(--container-bp) px-10 max-[980px]:px-[22px]">
        <div className="font-jetbrains text-[13px] text-bp-accent">## voyage</div>
        <div
          ref={containerRef}
          className="max-w-[820px] text-[44px] font-bold leading-[1.5] tracking-[-1px] max-[980px]:text-[30px]"
        >
          {WORDS.map((word, index) => (
            <span key={word.text + index}>
              {index > 0 && !word.glued ? " " : ""}
              <span className={`bp-voyage-word ${word.accent ? "bp-team" : ""} ${index < litCount ? "bp-on" : ""}`}>
                {word.text}
              </span>
            </span>
          ))}
        </div>
        <p
          ref={subRef}
          className={`bp-reveal mt-[22px] max-w-[640px] text-[15px] text-bp-fg-sub ${subInView ? "bp-in" : ""}`}
        >
          구성도를 그리고, 비용과 약점을 확인하는 첫 항해를 함께해요.
        </p>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[90px] opacity-50" aria-hidden>
        <svg className="bp-wave-svg h-full w-[200%]" viewBox="0 0 2400 90" preserveAspectRatio="none">
          <path
            d="M0 40 Q150 10 300 40 T600 40 T900 40 T1200 40 T1500 40 T1800 40 T2100 40 T2400 40"
            fill="none"
            stroke="var(--color-bp-accent)"
            strokeWidth="1.2"
            opacity="0.5"
          />
          <path
            d="M0 40 Q150 70 300 40 T600 40 T900 40 T1200 40 T1500 40 T1800 40 T2100 40 T2400 40"
            fill="none"
            stroke="var(--color-bp-accent)"
            strokeWidth="1.2"
            opacity="0.25"
            transform="translate(0 12)"
          />
        </svg>
      </div>
    </div>
  );
}
