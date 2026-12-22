import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useScrollProgress } from "./use-scroll-progress";

function mockViewport({ scrollY, scrollHeight, innerHeight }: { scrollY: number; scrollHeight: number; innerHeight: number }) {
  Object.defineProperty(window, "scrollY", { value: scrollY, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: innerHeight, configurable: true });
  Object.defineProperty(document.documentElement, "scrollHeight", { value: scrollHeight, configurable: true });
}

describe("useScrollProgress", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("마운트 시점의 스크롤 위치를 기준으로 초기값을 계산한다", async () => {
    mockViewport({ scrollY: 0, scrollHeight: 1000, innerHeight: 200 });
    const { result } = renderHook(() => useScrollProgress());

    await waitFor(() => expect(result.current).toEqual({ percent: 0, scrolled: false }));
  });

  it("스크롤하면 percent와 scrolled가 갱신된다", async () => {
    mockViewport({ scrollY: 0, scrollHeight: 1000, innerHeight: 200 });
    const { result } = renderHook(() => useScrollProgress());
    await waitFor(() => expect(result.current.percent).toBe(0));

    mockViewport({ scrollY: 400, scrollHeight: 1000, innerHeight: 200 });
    window.dispatchEvent(new Event("scroll"));

    await waitFor(() => expect(result.current).toEqual({ percent: 50, scrolled: true }));
  });

  it("문서가 뷰포트보다 작아서 스크롤할 공간이 없으면 percent는 0이다", async () => {
    mockViewport({ scrollY: 0, scrollHeight: 100, innerHeight: 200 });
    const { result } = renderHook(() => useScrollProgress());

    await waitFor(() => expect(result.current.percent).toBe(0));
  });

  it("resize 이벤트에도 다시 계산한다", async () => {
    mockViewport({ scrollY: 0, scrollHeight: 1000, innerHeight: 200 });
    const { result } = renderHook(() => useScrollProgress());
    await waitFor(() => expect(result.current.scrolled).toBe(false));

    mockViewport({ scrollY: 50, scrollHeight: 1000, innerHeight: 200 });
    window.dispatchEvent(new Event("resize"));

    await waitFor(() => expect(result.current.scrolled).toBe(true));
  });
});
