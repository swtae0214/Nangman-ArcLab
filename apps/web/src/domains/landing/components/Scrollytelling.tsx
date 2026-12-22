"use client";

import { useEffect, useState, type RefObject } from "react";
import { ArchitectureDiagram } from "./ArchitectureDiagram";
import { useCountUp } from "../hooks/use-count-up";
import { useReveal } from "../hooks/use-reveal";
import { useScrollyStep } from "../hooks/use-scrolly-step";

const STAGE_MOBILE_BREAKPOINT_PX = 980;

/**
 * 무대 카드를 데스크톱에서 화면 세로 중앙에 고정하기 위한 top 값. translate로 옮기면 sticky가
 * 멈추기 전(스크롤 초반)에도 transform이 항상 적용돼서 그림이 미리 위 제목과 겹치는 문제가 있었다
 * (실측으로 확인). top 값 자체를 카드 실제 높이의 절반만큼 끌어올리면 sticky의 멈춤 지점 계산에
 * 정확히 반영되어, 자기 칼럼이 시작하는 지점 위로는 올라가지 못한다. 모바일(≤980px)에서는 적용하지
 * 않고 기존 상단 고정 스타일을 그대로 쓴다.
 */
function useStageCenterStyle(stageRef: RefObject<HTMLDivElement | null>) {
  const [top, setTop] = useState<string | undefined>(undefined);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const update = () => {
      if (window.innerWidth <= STAGE_MOBILE_BREAKPOINT_PX) {
        setTop(undefined);
        return;
      }
      const height = stageEl.getBoundingClientRect().height;
      setTop(`calc(50% - ${height / 2}px)`);
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(stageEl);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [stageRef]);

  return top;
}

const STEPS = [
  {
    num: "01 · 캔버스",
    title: "서비스를 끌어다 놓고 연결해요",
    body: "로드밸런서, 웹 서버, DB, 캐시, CDN을 끌어다 놓고 Auto Scaling, Multi-AZ, Multi-Region으로 묶어요.",
  },
  {
    num: "02 · 비용",
    title: "월 비용의 하한값이 나와요",
    body: "배치한 서비스마다 사용량으로 월 비용을 계산해요. 계산하지 못한 항목은 따로 알려서, 합계는 하한값으로만 보여줘요.",
  },
  {
    num: "03 · 시뮬레이션",
    title: "요청이 몰리면 어떻게 될지 돌려 봐요",
    body: "사용자 노드에 요청 수를 입력하면, 서버 대수와 처리 능력에 따라 대기 시간과 가용성이 어떻게 달라지는지 계산해요.",
  },
  {
    num: "04 · 정적 검증",
    title: "약한 지점을 캔버스에서 바로 짚어요",
    body: "SPOF와 이중화 누락 등 14가지 규칙으로 구성을 점검하고, 문제가 되는 노드를 캔버스에 표시해요. 규칙마다 왜 문제인지 이유도 같이 적어 둬요.",
  },
] as const;

const PALETTE = [
  { label: "사용자", used: true },
  { label: "CDN", used: true },
  { label: "로드밸런서", used: true },
  { label: "웹 서버", used: true },
  { label: "캐시", used: true },
  { label: "DB Primary", used: true },
  { label: "DB Replica", used: true },
  { label: "컨테이너", used: false },
  { label: "큐", used: false },
  { label: "NAT", used: false },
];

const COST_ROWS = [
  { label: "CDN", value: 1457.41 },
  { label: "DB ×2", value: 249.66 },
  { label: "캐시", value: 91.25 },
  { label: "웹 서버 ×2", value: 60.74 },
  { label: "로드밸런서 ×2", value: 33.04 },
];
const COST_TOTAL = 1892.1;
const COST_BARS_FILLED = 8;
const COST_BARS_TOTAL = 10;
const COST_BAR_KEYS = Array.from({ length: COST_BARS_TOTAL }, (_, index) => `cost-bar-${index}`);

function CostRow({ label, value, active, reducedMotion }: Readonly<{ label: string; value: number; active: boolean; reducedMotion: boolean }>) {
  const amount = useCountUp(value, active, reducedMotion);
  return (
    <div className="flex items-center justify-between gap-2.5 font-jetbrains text-xs leading-7 text-bp-fg-sub">
      <span>{label}</span>
      <b className="font-medium text-bp-fg">${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>
    </div>
  );
}

function SimStat({ label, value, decimals, unit, active, reducedMotion }: Readonly<{ label: string; value: number; decimals: number; unit: string; active: boolean; reducedMotion: boolean }>) {
  const amount = useCountUp(value, active, reducedMotion, 1000);
  return (
    <div className="mb-4">
      <label className="block font-jetbrains text-[11px] text-bp-fg-mute">{label}</label>
      <strong className="text-[28px] tracking-[-0.6px] text-bp-fg">
        {amount.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
        <u className="ml-[3px] text-sm font-normal not-italic text-bp-fg-sub">{unit}</u>
      </strong>
    </div>
  );
}

export function Scrollytelling({ reducedMotion }: Readonly<{ reducedMotion: boolean }>) {
  const { gridRef, stageRef, stepHeadingRefs, step, drawn } = useScrollyStep(STEPS.length);
  const stageCenterTop = useStageCenterStyle(stageRef);
  const { ref: eyebrowRef, inView: eyebrowInView } = useReveal<HTMLDivElement>();
  const { ref: headingRef, inView: headingInView } = useReveal<HTMLHeadingElement>();
  const eyebrowClassName = `bp-reveal font-jetbrains text-[13px] text-bp-accent ${eyebrowInView ? "bp-in" : ""}`;
  const headingClassName = `bp-reveal m-0 text-[34px] font-bold tracking-[-0.8px] text-bp-fg max-[980px]:text-[22px] ${headingInView ? "bp-in" : ""}`;

  return (
    <section id="how" className="border-t border-bp-line pt-28 pb-10 max-[980px]:py-20">
      <div className="mx-auto max-w-(--container-bp) px-10 max-[980px]:px-[22px]">
        <div ref={eyebrowRef} className={eyebrowClassName}>
          ## how it works
        </div>
        <h2 ref={headingRef} className={headingClassName}>
          그리고, 계산하고, 돌려 보고, 점검해요
        </h2>

        <div ref={gridRef} className="mt-14 grid grid-cols-[420px_1fr] items-start gap-16 max-[980px]:flex max-[980px]:flex-col max-[980px]:gap-0">
          <div className="max-[980px]:order-1">
            {STEPS.map((stepItem, index) => (
              <div
                key={stepItem.num}
                className={`flex min-h-[78vh] flex-col justify-center opacity-30 transition-opacity duration-400 first:min-h-[60vh] first:justify-start first:pt-5 last:min-h-[70vh] min-[981px]:last:min-h-[85vh]! max-[980px]:min-h-[40vh] max-[980px]:justify-start max-[980px]:pt-6 ${
                  step === index ? "opacity-100" : ""
                }`}
              >
                <div className="mb-2.5 font-jetbrains text-sm text-bp-accent">{stepItem.num}</div>
                <h3
                  ref={(el) => {
                    stepHeadingRefs.current[index] = el;
                  }}
                  className="m-0 text-[28px] font-bold tracking-[-0.6px] text-bp-fg max-[980px]:text-[22px]"
                >
                  {stepItem.title}
                </h3>
                <p className="mt-3.5 max-w-[380px] text-base leading-[1.8] text-bp-fg-sub max-[980px]:text-[15px]">{stepItem.body}</p>
              </div>
            ))}
          </div>

          <div
            ref={stageRef}
            style={stageCenterTop ? { top: stageCenterTop } : undefined}
            className="sticky top-[68px] max-[980px]:static max-[980px]:order-0 max-[980px]:sticky max-[980px]:z-[5] max-[980px]:-mx-[22px] max-[980px]:bg-bp-bg max-[980px]:px-[22px] max-[980px]:py-2"
          >
            <div className="overflow-hidden rounded-[var(--radius-bp-card)] border border-bp-line-strong bg-[#0A0B0D]">
              <div className="flex h-[34px] items-center gap-[7px] border-b border-bp-line bg-[#141414] px-3.5">
                <i className="h-[9px] w-[9px] rounded-[5px] bg-[#3a3a3a]" />
                <i className="h-[9px] w-[9px] rounded-[5px] bg-[#3a3a3a]" />
                <i className="h-[9px] w-[9px] rounded-[5px] bg-[#3a3a3a]" />
                <span className="ml-3 font-jetbrains text-[11px] text-bp-fg-mute">샘플 3-Tier 아키텍처</span>
              </div>
              <div className="grid grid-cols-[1fr_244px] items-stretch max-[980px]:grid-cols-1">
                <div
                  className="flex items-center"
                  style={{ backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.07) 1px, transparent 1.5px)", backgroundSize: "22px 22px" }}
                >
                  <ArchitectureDiagram variant="stage" step={step} drawn={drawn} reducedMotion={reducedMotion} idPrefix="stage" />
                </div>

                <div className="relative min-h-[330px] border-l border-bp-line bg-bp-card p-4 max-[980px]:min-h-[232px] max-[980px]:border-l-0 max-[980px]:border-t">
                  {step === 0 && (
                    <div>
                      <div className="mb-3 font-jetbrains text-[11px] text-bp-fg-mute">컴포넌트</div>
                      <div className="grid grid-cols-2 gap-2">
                        {PALETTE.map((item) => (
                          <span
                            key={item.label}
                            className={`rounded-lg border px-1.5 py-2.5 text-center text-[11px] ${
                              item.used ? "border-bp-accent/50 bg-bp-accent-soft text-bp-fg" : "border-bp-line text-bp-fg-sub"
                            }`}
                          >
                            {item.label}
                          </span>
                        ))}
                      </div>
                      <div className="mt-3.5 text-[11px] text-bp-fg-mute">그룹: Auto Scaling · Multi-AZ</div>
                    </div>
                  )}

                  {step === 1 && (
                    <div>
                      <div className="mb-3 font-jetbrains text-[11px] text-bp-fg-mute">예상 비용 · 예시</div>
                      {COST_ROWS.map((row) => (
                        <CostRow key={row.label} label={row.label} value={row.value} active={step === 1} reducedMotion={reducedMotion} />
                      ))}
                      <div className="mt-2.5 border-t border-bp-line pt-3">
                        <div className="text-[26px] font-bold tracking-[-0.5px] text-bp-fg">
                          월 <CostTotal active={step === 1} reducedMotion={reducedMotion} /> 이상
                        </div>
                        <small className="mt-0.5 block text-[11px] text-bp-fg-mute">계산 대상 10개 중 8개 반영</small>
                        <div className="mt-2.5 flex gap-1">
                          {COST_BAR_KEYS.map((key, index) => (
                            <i key={key} className={`h-1.5 flex-1 rounded-[3px] ${index < COST_BARS_FILLED ? "bg-bp-accent" : "bg-[#2a2d33]"}`} />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {step === 2 && (
                    <div>
                      <div className="mb-3 font-jetbrains text-[11px] text-bp-fg-mute">시뮬레이션 · 예시 값</div>
                      <SimStat label="요청 수" value={500} decimals={0} unit="req/s" active={step === 2} reducedMotion={reducedMotion} />
                      <SimStat label="평균 응답" value={18} decimals={0} unit="ms" active={step === 2} reducedMotion={reducedMotion} />
                      <SimStat label="가용성" value={99.94} decimals={2} unit="%" active={step === 2} reducedMotion={reducedMotion} />
                      <div className="text-[11px] text-bp-fg-mute">예시 값이에요. 서버 대수를 바꾸면 달라져요.</div>
                    </div>
                  )}

                  {step === 3 && (
                    <div>
                      <div className="mb-3 font-jetbrains text-[11px] text-bp-fg-mute">정적 검증</div>
                      <div className="mb-2.5 text-[15px] font-bold text-bp-fg">14개 규칙 중 11개 통과</div>
                      <div className="rounded-[10px] border border-bp-sev-warning/50 bg-bp-sev-warning/[0.07] p-3">
                        <span className="inline-flex items-center gap-1 rounded-md bg-bp-sev-warning/15 px-2 py-0.5 text-[11px] font-bold text-bp-sev-warning">
                          ▲ 경고
                        </span>
                        <b className="mt-2 block text-[13px] text-bp-fg">진입점의 WAF 보호 여부</b>
                        <p className="mt-1.5 text-xs leading-[1.6] text-bp-fg-sub">
                          CDN이나 API Gateway 앞에 WAF가 없으면, 흔한 웹 공격에 그대로 노출돼요.
                        </p>
                      </div>
                      <div className="mt-2.5 rounded-lg border border-bp-line px-[11px] py-2.5 text-xs text-bp-fg-sub">✓ 통과한 규칙 11개</div>
                      <a href="#rules" className="mt-2.5 block text-xs text-bp-accent hover:underline">
                        전체 규칙 14개 보기 →
                      </a>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function CostTotal({ active, reducedMotion }: Readonly<{ active: boolean; reducedMotion: boolean }>) {
  const total = useCountUp(COST_TOTAL, active, reducedMotion, 1000);
  return <span className="font-jetbrains">${total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>;
}
