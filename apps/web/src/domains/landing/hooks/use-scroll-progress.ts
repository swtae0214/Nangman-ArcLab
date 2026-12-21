"use client";

import { useEffect, useState } from "react";

interface ScrollProgress {
  /** 문서를 끝까지 스크롤했을 때를 100으로 둔 진행률(%) — 상단 진행 바 너비에 쓴다. */
  percent: number;
  /** 헤더에 반투명 배경(블러)을 줄지 — 스크롤이 살짝이라도 내려갔는지. */
  scrolled: boolean;
}

/** 스크롤 이벤트를 rAF로 스로틀해서 상단 진행 바 + 헤더 배경 전환에 같이 쓴다. */
export function useScrollProgress(): ScrollProgress {
  const [state, setState] = useState<ScrollProgress>({ percent: 0, scrolled: false });

  useEffect(() => {
    let ticking = false;

    const measure = () => {
      const scrollTop = window.scrollY;
      const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
      setState({
        percent: scrollHeight > 0 ? (scrollTop / scrollHeight) * 100 : 0,
        scrolled: scrollTop > 8,
      });
      ticking = false;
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
  }, []);

  return state;
}
