"use client";

import Image from "next/image";
import { siteConfig } from "@/config/site";
import { useReveal } from "../hooks/use-reveal";
import { useScrollTilt } from "../hooks/use-scroll-tilt";

const CAPTIONS = ["샘플 3-Tier 구성", "월 $1,892.10 이상", "계산 대상 10개 중 8개 반영"];

export function EditorShowcase({ reducedMotion }: Readonly<{ reducedMotion: boolean }>) {
  const { ref: tiltRef, style: tiltStyle } = useScrollTilt(reducedMotion);
  const { ref: eyebrowRef, inView: eyebrowInView } = useReveal<HTMLDivElement>();
  const { ref: headingRef, inView: headingInView } = useReveal<HTMLHeadingElement>();
  const { ref: leadRef, inView: leadInView } = useReveal<HTMLParagraphElement>();
  const { ref: captionRef, inView: captionInView } = useReveal<HTMLDivElement>();

  const eyebrowClassName = `bp-reveal font-jetbrains text-[13px] text-bp-accent ${eyebrowInView ? "bp-in" : ""}`;
  const headingClassName = `bp-reveal m-0 text-[34px] font-bold tracking-[-0.8px] text-bp-fg max-[980px]:text-[22px] ${headingInView ? "bp-in" : ""}`;
  const leadClassName = `bp-reveal mt-3.5 max-w-[640px] text-base text-bp-fg-sub ${leadInView ? "bp-in" : ""}`;
  const captionClassName = `bp-reveal mt-6 flex flex-wrap justify-center gap-7 font-jetbrains text-xs text-bp-fg-mute ${captionInView ? "bp-in" : ""}`;

  return (
    <section className="pb-28 pt-5 max-[980px]:pb-20">
      <div className="mx-auto max-w-(--container-bp) px-10 max-[980px]:px-[22px]">
        <div ref={eyebrowRef} className={eyebrowClassName}>
          ## the editor
        </div>
        <h2 ref={headingRef} className={headingClassName}>
          실제 편집기 화면이에요
        </h2>
        <p ref={leadRef} className={leadClassName}>
          왼쪽에서 구성도를 그리면 오른쪽 패널에 비용, 검증, 시뮬레이션이 같이 바뀌어요.
        </p>

        <div className="mt-12" style={{ perspective: "1500px" }}>
          <div
            ref={tiltRef}
            style={{ transformOrigin: "50% 0", transform: tiltStyle.transform, opacity: tiltStyle.opacity, willChange: "transform" }}
            className="mx-auto max-w-[880px] overflow-hidden rounded-[var(--radius-bp-card)] border border-bp-line-strong bg-bp-card"
          >
            <div className="flex h-[34px] items-center gap-[7px] border-b border-bp-line bg-[#141414] px-3.5">
              <i className="h-[9px] w-[9px] rounded-[5px] bg-[#3a3a3a]" />
              <i className="h-[9px] w-[9px] rounded-[5px] bg-[#3a3a3a]" />
              <i className="h-[9px] w-[9px] rounded-[5px] bg-[#3a3a3a]" />
              <span className="ml-3 font-jetbrains text-[11px] text-bp-fg-mute">{siteConfig.nameLower}.nangman.cloud/editor</span>
            </div>
            {/* TODO: public/home-redesign/editor-screenshot.jpg는 760px짜리 임시 저해상도 캡처(구
                브랜딩)예요. 실제 화면으로 교체할 때 editor-screenshot.png(가능하면 2배 해상도)로
                바꿔주세요. */}
            <Image
              src="/home-redesign/editor-screenshot.jpg"
              alt="편집기 화면: 왼쪽 구성도 캔버스, 오른쪽 예상 비용 패널"
              width={760}
              height={475}
              className="block h-auto w-full"
            />
          </div>
        </div>
        <div ref={captionRef} className={captionClassName}>
          {CAPTIONS.map((text) => (
            <span key={text}>{text}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
