import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCountUp } from "./use-count-up";

describe("useCountUp", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("active가 false면 0을 그대로 반환한다", () => {
    const { result } = renderHook(() => useCountUp(100, false, false));
    expect(result.current).toBe(0);
  });

  it("reducedMotion이면 active와 무관하게 target을 바로 반환한다", () => {
    const { result } = renderHook(() => useCountUp(100, true, true));
    expect(result.current).toBe(100);
  });

  it("active가 true면 시간이 지나며 target까지 올라간다", () => {
    const { result } = renderHook(() => useCountUp(100, true, false, 1000));

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(result.current).toBeCloseTo(100, 2);
  });

  it("active가 false로 바뀌면 더 이상 값이 바뀌지 않는다", () => {
    const { result, rerender } = renderHook(({ active }) => useCountUp(100, active, false, 1000), {
      initialProps: { active: true },
    });

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    const valueAfterAnimation = result.current;
    expect(valueAfterAnimation).toBeCloseTo(100, 2);

    rerender({ active: false });
    expect(result.current).toBe(valueAfterAnimation);
  });
});
