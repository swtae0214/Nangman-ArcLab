"use client";

import { useEffect, useRef, useState } from "react";

const HEADER_HEIGHT_PX = 68;
const DESKTOP_THRESHOLD_RATIO = 0.5;
const MOBILE_BREAKPOINT_PX = 980;
const MOBILE_THRESHOLD_RATIO = 0.8;

/**
 * #how 스크롤리텔링의 "지금 몇 번째 단계인지" 계산. IntersectionObserver로 단계를 고르면
 * 위→아래/아래→위로 스크롤할 때 무대와 글이 어긋나는 문제가 있어서(이전 버전에서 겪음), 각 단계
 * h3의 세로 중심이 임계선(데스크톱은 header 아래 '보이는 화면' 영역의 세로 중앙 — 무대 창도 그
 * 영역 안에서 중앙에 떠 있어서 글과 나란히 맞춘다. 모바일은 무대 바로 아래 기준) 이하인 마지막
 * 단계를 고르는 방식으로 고정한다. 스크롤마다 다시 계산해도 같은 스크롤 위치면 항상 같은 단계가 나온다.
 */
export function useScrollyStep(stepCount: number) {
  const gridRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const stepHeadingRefs = useRef<(HTMLHeadingElement | null)[]>([]);
  const [step, setStep] = useState(0);
  const [drawn, setDrawn] = useState(false);
  const hasStarted = useRef(false);

  useEffect(() => {
    const grid = gridRef.current;
    const stage = stageRef.current;
    if (!grid || !stage) return;

    const startObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          setDrawn(true);
          if (!hasStarted.current) {
            hasStarted.current = true;
            setStep(0);
          }
        }
      },
      { threshold: 0.25 },
    );
    startObserver.observe(stage);

    let ticking = false;
    const pickStep = () => {
      ticking = false;
      const viewportHeight = window.innerHeight;
      const gridRect = grid.getBoundingClientRect();
      if (gridRect.bottom < 0 || gridRect.top > viewportHeight) return;

      let threshold = HEADER_HEIGHT_PX + (viewportHeight - HEADER_HEIGHT_PX) * DESKTOP_THRESHOLD_RATIO;
      if (window.innerWidth <= MOBILE_BREAKPOINT_PX) {
        const stageBottom = stage.getBoundingClientRect().bottom;
        threshold = stageBottom + (viewportHeight - stageBottom) * MOBILE_THRESHOLD_RATIO;
      }

      let best = 0;
      for (let index = 0; index < stepCount; index += 1) {
        const heading = stepHeadingRefs.current[index];
        if (!heading) continue;
        const rect = heading.getBoundingClientRect();
        const center = (rect.top + rect.bottom) / 2;
        if (center <= threshold) best = index;
      }
      setStep((current) => (current === best ? current : best));
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(pickStep);
      }
    };

    pickStep();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      startObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [stepCount]);

  return { gridRef, stageRef, stepHeadingRefs, step, drawn };
}
