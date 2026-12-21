"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 항해 배너의 "단어가 스크롤에 따라 하나씩 밝아지는" 효과. 목업의 공식을 그대로 쓴다:
 * q = clamp((vh*0.8 - 배너top) / (배너높이*0.8), 0, 1), 밝혀진 단어 수 = round(q * 전체 단어 수).
 */
export function useVoyageReveal(wordCount: number, reducedMotion: boolean) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [litCount, setLitCount] = useState(0);

  useEffect(() => {
    if (reducedMotion) return;
    const container = containerRef.current;
    if (!container) return;

    let ticking = false;
    const update = () => {
      ticking = false;
      const viewportHeight = window.innerHeight;
      const rect = container.getBoundingClientRect();
      const progress = Math.min(Math.max((viewportHeight * 0.8 - rect.top) / (rect.height * 0.8), 0), 1);
      setLitCount(Math.round(progress * wordCount));
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [wordCount, reducedMotion]);

  return { containerRef, litCount };
}
