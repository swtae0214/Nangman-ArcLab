import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useDesignsViewMode } from "./use-designs-view-mode";

describe("useDesignsViewMode", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, "", "/");
  });

  afterEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, "", "/");
  });

  it("기본값은 split이다", () => {
    const { result } = renderHook(() => useDesignsViewMode());
    expect(result.current[0]).toBe("split");
  });

  it("localStorage에 저장된 값을 마운트 시 읽어온다", () => {
    window.localStorage.setItem("bluprif:designs:view", "table");
    const { result } = renderHook(() => useDesignsViewMode());
    expect(result.current[0]).toBe("table");
  });

  it("URL 쿼리(?view=)가 있으면 localStorage보다 우선한다", () => {
    window.localStorage.setItem("bluprif:designs:view", "table");
    window.history.replaceState({}, "", "/?view=split");
    const { result } = renderHook(() => useDesignsViewMode());
    expect(result.current[0]).toBe("split");
  });

  it("setView를 호출하면 상태와 localStorage, URL 쿼리가 모두 바뀐다", () => {
    const { result } = renderHook(() => useDesignsViewMode());
    act(() => {
      result.current[1]("table");
    });
    expect(result.current[0]).toBe("table");
    expect(window.localStorage.getItem("bluprif:designs:view")).toBe("table");
    expect(new URL(window.location.href).searchParams.get("view")).toBe("table");
  });
});
