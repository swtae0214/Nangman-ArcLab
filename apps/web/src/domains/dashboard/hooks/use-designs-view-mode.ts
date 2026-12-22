"use client";

import { useEffect, useState } from "react";

export type DesignsViewMode = "split" | "table";

const STORAGE_KEY = "bluprif:designs:view";
const DEFAULT_VIEW: DesignsViewMode = "split";

function isViewMode(value: string | null): value is DesignsViewMode {
  return value === "split" || value === "table";
}

/**
 * 목록+상세/표 보기 전환을 localStorage + URL 쿼리(?view=)로 기억한다. AuthErrorBanner.tsx와 같은
 * 이유로 useSearchParams 대신 마운트 후 window.location을 직접 읽는다 — 그래야 서버 렌더와 첫
 * 클라이언트 렌더가 항상 "split"으로 일치해서 hydration 불일치가 안 생긴다. 쿼리가 있으면 쿼리가
 * 우선이다.
 */
export function useDesignsViewMode(): [DesignsViewMode, (next: DesignsViewMode) => void] {
  const [viewState, setViewState] = useState<DesignsViewMode>(DEFAULT_VIEW);

  useEffect(() => {
    const queryView = new URLSearchParams(window.location.search).get("view");
    if (isViewMode(queryView)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- AuthErrorBanner.tsx와 동일하게, 브라우저 전용 값(쿼리)을 읽어와 동기화하는 초기 1회 effect
      setViewState(queryView);
      return;
    }
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (isViewMode(stored)) {
        setViewState(stored);
      }
    } catch {
      // localStorage를 막아둔 환경(시크릿 모드 등)에서도 기본값(cards)으로 정상 동작해야 한다.
    }
  }, []);

  const setView = (next: DesignsViewMode) => {
    setViewState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // 위와 동일 — 저장 실패해도 화면 동작 자체는 막지 않는다.
    }
    const url = new URL(window.location.href);
    url.searchParams.set("view", next);
    window.history.replaceState({}, "", url);
  };

  return [viewState, setView];
}
