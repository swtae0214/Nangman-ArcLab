"use client";

import { useEffect, useRef, useState } from "react";

interface TiltStyle {
  transform: string;
  opacity: number;
}

const FLAT: TiltStyle = { transform: "none", opacity: 1 };
const INITIAL_TILTED: TiltStyle = { transform: "rotateX(16deg) scale(0.9)", opacity: 0.35 };

/**
 * EditorShowcase 스크린샷이 스크롤에 따라 기울어진 상태에서 정면으로 펴지는 효과. reduced-motion일
 * 땐 항상 펴진 상태(FLAT)를 그대로 반환한다(내부 애니메이션 state와 무관하게 렌더 시점에 결정) —
 * reduced-motion 여부는 SSR 직후 뒤늦게 바뀔 수 있어서, 마운트 시점 state 초기값만으로는 놓치는
 * 경우가 있었다.
 */
export function useScrollTilt(reducedMotion: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<TiltStyle>(INITIAL_TILTED);

  useEffect(() => {
    if (reducedMotion) return;
    const el = ref.current;
    if (!el) return;

    let ticking = false;
    const measure = () => {
      ticking = false;
      const viewportHeight = window.innerHeight;
      const rect = el.getBoundingClientRect();
      const progress = Math.min(Math.max((viewportHeight * 0.95 - rect.top) / (viewportHeight * 0.75), 0), 1);
      setStyle({
        transform: `rotateX(${((1 - progress) * 16).toFixed(2)}deg) scale(${(0.9 + 0.1 * progress).toFixed(3)})`,
        opacity: Number((0.35 + 0.65 * progress).toFixed(2)),
      });
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(measure);
      }
    };

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [reducedMotion]);

  return { ref, style: reducedMotion ? FLAT : style };
}
