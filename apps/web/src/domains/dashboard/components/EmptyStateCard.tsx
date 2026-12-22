"use client";

import { SAMPLE_ARCHITECTURES } from "../sample-architectures";

const STEPS = [
  { order: "01", title: "그리기", body: "서비스를 놓고 연결해요." },
  { order: "02", title: "확인하기", body: "비용 하한값, 시뮬레이션, 점검 결과를 같은 화면에서 봐요." },
  { order: "03", title: "고치기", body: "확인할 점을 따라 구성을 바꾸고 다시 비교해요." },
];

interface EmptyStateCardProps {
  onStartBlank: () => void;
  onLoadSample: (sampleIndex: number) => void;
  isLoadingSample: boolean;
  loadSampleErrorMessage?: string | null;
}

/** docs/dashboard-redesign 목업의 빈 상태(설계 0개) — 빈 캔버스로 시작 / 샘플 불러오기 + 3단계 안내. */
export function EmptyStateCard({ onStartBlank, onLoadSample, isLoadingSample, loadSampleErrorMessage }: Readonly<EmptyStateCardProps>) {
  const firstSample = SAMPLE_ARCHITECTURES[0]!;

  return (
    <div className="mt-6 text-center">
      <div className="font-jetbrains text-[13px] text-dash-accent">$ bluprif --start</div>
      <h2 className="m-0 mt-3 text-[32px] font-extrabold tracking-[-0.8px] text-dash-fg max-[760px]:text-[26px]">
        첫 설계를 만들어 볼까요?
      </h2>
      <p className="mt-2.5 text-[16px] text-dash-fg-sub">빈 캔버스에서 직접 그리거나, 샘플을 불러와 바꿔 보세요.</p>

      <div className="mt-8 flex flex-wrap justify-center gap-5">
        <div className="w-full max-w-[380px] overflow-hidden rounded-[var(--radius-dash-card)] border border-dash-accent/60 bg-dash-card text-left">
          <div className="h-30 border-b border-dash-line bg-dash-thumb" />
          <div className="p-4">
            <b className="text-[18px] text-dash-fg">빈 캔버스로 시작</b>
            <p className="mb-3 mt-1 min-h-11.5 text-[14px] leading-[1.65] text-dash-fg-sub">
              서비스를 끌어다 놓고 선으로 연결하며 처음부터 그려요.
            </p>
            <button
              type="button"
              onClick={onStartBlank}
              className="h-11 w-full rounded-xl bg-dash-accent text-[15px] font-bold text-dash-on-accent hover:brightness-110"
            >
              시작하기
            </button>
          </div>
        </div>
        <div className="w-full max-w-[380px] overflow-hidden rounded-[var(--radius-dash-card)] border border-dash-line bg-dash-card text-left">
          <div className="h-30 border-b border-dash-line bg-dash-thumb" />
          <div className="p-4">
            <b className="text-[18px] text-dash-fg">샘플 불러오기</b>
            <p className="mb-3 mt-1 min-h-11.5 text-[14px] leading-[1.65] text-dash-fg-sub">
              {firstSample.description}이 이미 그려져 있어요. 비용과 점검 결과부터 살펴보세요.
            </p>
            <button
              type="button"
              disabled={isLoadingSample}
              onClick={() => onLoadSample(0)}
              className="h-11 w-full rounded-xl border border-dash-line-strong text-[15px] font-bold text-dash-fg hover:bg-dash-hover disabled:opacity-60"
            >
              샘플 불러오기
            </button>
            {loadSampleErrorMessage && <p className="mt-2 text-[13px] text-dash-sev-critical">{loadSampleErrorMessage}</p>}
          </div>
        </div>
      </div>

      <div className="mx-auto mt-10 grid max-w-[1000px] grid-cols-3 gap-4 text-left max-[760px]:grid-cols-1">
        {STEPS.map((step) => (
          <div key={step.order} className="rounded-xl border border-dash-line bg-dash-card p-[18px]">
            <em className="font-jetbrains text-[13px] font-normal not-italic text-dash-accent">{step.order}</em>
            <b className="mt-1.5 block text-[17px] text-dash-fg">{step.title}</b>
            <span className="mt-1.5 block text-[14px] leading-[1.65] text-dash-fg-sub">{step.body}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
