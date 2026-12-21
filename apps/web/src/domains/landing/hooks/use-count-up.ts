"use client";

import { useEffect, useState } from "react";

/**
 * active가 true가 될 때마다(스크롤리 단계에 들어올 때마다) 0에서 target까지 다시 세어 올라간다.
 * reduced-motion일 땐 항상 최종값을 그대로 반환한다(내부 애니메이션 state와 무관하게 렌더 시점에
 * 결정) — reduced-motion 여부는 SSR 직후 뒤늦게 바뀔 수 있어서, 마운트 시점 state 초기값만으로는
 * 놓치는 경우가 있었다.
 */
export function useCountUp(target: number, active: boolean, reducedMotion: boolean, durationMs = 1000) {
  const [animatedValue, setAnimatedValue] = useState(0);

  useEffect(() => {
    if (!active || reducedMotion) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - start) / durationMs, 1);
      const eased = 1 - (1 - progress) ** 3;
      setAnimatedValue(target * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, target, reducedMotion, durationMs]);

  return reducedMotion ? target : animatedValue;
}
