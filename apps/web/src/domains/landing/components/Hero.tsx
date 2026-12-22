"use client";

import type { CurrentUser } from "@nangman/shared-types";
import { useEffect, useState } from "react";
import { siteConfig } from "@/config/site";
import { ArchitectureDiagram } from "./ArchitectureDiagram";
import { StartCta } from "./StartCta";

const HERO_COST = 1892.1;
const COUNT_UP_DELAY_MS = 2300;
const COUNT_UP_DURATION_MS = 1600;

function formatCost(value: number) {
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * 히어로 칩의 "월 $0.00 이상" → "월 $1,892.10 이상" 카운트업. reduced-motion일 땐 항상 최종값을
 * 그대로 반환한다(내부 애니메이션 state와 무관하게 렌더 시점에 결정) — reduced-motion 여부는 SSR
 * 직후 뒤늦게 바뀔 수 있어서, 마운트 시점 state 초기값만으로는 놓치는 경우가 있었다.
 */
function useHeroCostCountUp(reducedMotion: boolean) {
  const [animatedCost, setAnimatedCost] = useState(0);

  useEffect(() => {
    if (reducedMotion) return;
    let frame = 0;
    const timeout = setTimeout(() => {
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min((now - start) / COUNT_UP_DURATION_MS, 1);
        const eased = 1 - (1 - progress) ** 3;
        setAnimatedCost(HERO_COST * eased);
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, COUNT_UP_DELAY_MS);
    return () => {
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
    };
  }, [reducedMotion]);

  return reducedMotion ? HERO_COST : animatedCost;
}

export function Hero({ user, reducedMotion }: Readonly<{ user: CurrentUser | null | undefined; reducedMotion: boolean }>) {
  const displayCost = useHeroCostCountUp(reducedMotion);

  return (
    <section className="relative overflow-hidden pb-24 pt-[72px]">
      <div
        className="pointer-events-none absolute -right-[10%] -top-[20%] h-[720px] w-[720px] rounded-full blur-[10px]"
        style={{ background: "radial-gradient(closest-side, rgba(91,157,255,0.16), transparent)" }}
        aria-hidden
      />
      <div className="relative mx-auto grid max-w-(--container-bp) grid-cols-[480px_1fr] items-center gap-14 px-10 max-[980px]:grid-cols-1 max-[980px]:px-[22px]">
        <div>
          <div className="mb-5 font-jetbrains text-[13px] text-bp-accent">
            $ {siteConfig.nameLower} --learn aws
            <i className="bp-cursor-blink ml-[3px] inline-block h-[15px] w-2 translate-y-[2px] bg-bp-accent" aria-hidden />
          </div>
          <h1 className="m-0 text-[46px] font-extrabold leading-[1.28] tracking-[-1.2px] text-bp-fg max-[980px]:text-[34px]">
            AWS 구성도를 그리면
            <br />
            <em className="not-italic text-bp-accent">비용</em>과 <em className="not-italic text-bp-accent">약점</em>이
            <br />
            바로 보여요
          </h1>
          <p className="mt-[22px] text-[17px] leading-[1.75] text-bp-fg-sub">
            서비스를 끌어다 놓고 선으로 연결하세요. 월 비용의 하한값, 요청이 몰릴 때의 대기 시간, 장애에 약한 지점을 같은
            화면에서 확인할 수 있어요.
          </p>
          <div className="mt-[30px] flex gap-3">
            <StartCta user={user} label="빈 캔버스로 시작 →" loggedInLabel="캔버스 시작하기 →" />
            <a
              href="#how"
              className="inline-flex h-[46px] items-center gap-2 rounded-[var(--radius-bp-btn)] border border-bp-line-strong px-[22px] font-sans text-[15px] font-medium text-bp-fg hover:border-bp-fg"
            >
              작동 방식 보기
            </a>
          </div>
          <div className="mt-[22px] text-[13px] text-bp-fg-mute">학습용 도구예요. 비용은 실제 청구서와 다를 수 있어요.</div>
        </div>

        <div className="relative">
          <div className="overflow-hidden rounded-[var(--radius-bp-card)] border border-bp-line-strong bg-bp-card shadow-[0_30px_80px_rgba(0,0,0,0.55)]">
            <div className="flex h-[34px] items-center gap-[7px] border-b border-bp-line bg-[#141414] px-3.5">
              <i className="h-[9px] w-[9px] rounded-[5px] bg-[#3a3a3a]" />
              <i className="h-[9px] w-[9px] rounded-[5px] bg-[#3a3a3a]" />
              <i className="h-[9px] w-[9px] rounded-[5px] bg-[#3a3a3a]" />
              <span className="ml-3 font-jetbrains text-[11px] text-bp-fg-mute">{siteConfig.nameLower}.nangman.cloud/editor</span>
            </div>
            <div
              className="bg-[#0A0B0D]"
              style={{ backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.07) 1px, transparent 1.5px)", backgroundSize: "22px 22px" }}
            >
              <ArchitectureDiagram variant="intro" reducedMotion={reducedMotion} idPrefix="hero" />
            </div>
          </div>

          <div
            className="bp-chip-float absolute -bottom-0 -left-[22px] flex items-center gap-2 rounded-[10px] border border-bp-line-strong bg-[#101114]/92 px-3 py-2 text-[13px] shadow-[0_12px_30px_rgba(0,0,0,0.45)] backdrop-blur-sm max-[980px]:hidden"
            style={{ animationDelay: "1.9s", bottom: "70px" }}
          >
            <span className="inline-block h-2 w-2 rounded-[5px] bg-bp-accent" />{" "}
            월 <b className="font-jetbrains font-bold">{formatCost(displayCost)}</b> 이상
          </div>
          <div
            className="bp-chip-float absolute -top-[18px] right-7 flex items-center gap-2 rounded-[10px] border border-bp-line-strong bg-[#101114]/92 px-3 py-2 text-[13px] shadow-[0_12px_30px_rgba(0,0,0,0.45)] backdrop-blur-sm max-[980px]:hidden"
            style={{ animationDelay: "2.4s" }}
          >
            <span className="inline-block h-2 w-2 rounded-[5px] bg-bp-sev-warning" />{" "}
            확인할 점 <b className="font-jetbrains font-bold">1</b>
          </div>
        </div>
      </div>
    </section>
  );
}
