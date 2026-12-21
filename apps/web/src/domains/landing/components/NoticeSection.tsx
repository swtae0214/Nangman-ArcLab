const LIMITS = [
  { title: "하한값이에요", body: "계산하지 못한 항목이 있으면 합계에 \"이상\"을 붙여요. 빠진 항목은 목록으로 보여줘요." },
  { title: "가격 기준", body: "us-east-1 온디맨드, 월 730시간 기준이에요. 가격 기준일은 화면에 표시해요." },
  { title: "무료 제공량", body: "매달 영구 제공되는 무료 제공량만 반영해요. 12개월 체험과 신규 크레딧은 반영하지 않아요." },
] as const;

/** 인터랙션이 없는 정적 섹션이라 클라이언트 훅 없이 둔다. */
export function NoticeSection() {
  return (
    <section id="notice" className="pb-28 pt-10 max-[980px]:pb-20">
      <div className="mx-auto max-w-(--container-bp) px-10 max-[980px]:px-[22px]">
        <div className="font-jetbrains text-[13px] text-bp-accent">## basis</div>
        <h2 className="m-0 text-[34px] font-bold tracking-[-0.8px] text-bp-fg max-[980px]:text-[22px]">요금은 이렇게 계산해요</h2>
        <div className="mt-8 grid grid-cols-3 gap-4 max-[980px]:grid-cols-1">
          {LIMITS.map((limit) => (
            <div key={limit.title} className="rounded-xl border border-bp-line p-[22px]">
              <b className="text-base text-bp-fg">{limit.title}</b>
              <p className="m-0 mt-2 text-sm leading-[1.7] text-bp-fg-sub">{limit.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
