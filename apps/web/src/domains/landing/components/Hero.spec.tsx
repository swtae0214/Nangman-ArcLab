import { render, screen } from "@testing-library/react";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { GITHUB_LOGIN_URL } from "@/lib/api";
import { Hero } from "./Hero";

describe("Hero", () => {
  it("로그인 전이면 GitHub 로그인 CTA를 보여준다", () => {
    render(<Hero user={null} reducedMotion={true} />);
    expect(screen.getByRole("link", { name: "빈 캔버스로 시작 →" })).toHaveAttribute("href", GITHUB_LOGIN_URL);
  });

  it("reducedMotion이면 카운트업 없이 최종 비용을 바로 보여준다", () => {
    render(<Hero user={null} reducedMotion={true} />);
    expect(screen.getByText("$1,892.10")).toBeInTheDocument();
  });

  it("reducedMotion이 아니면 처음엔 $0.00에서 시작해 시간이 지나면 올라간다", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
    render(<Hero user={null} reducedMotion={false} />);
    expect(screen.getByText("$0.00")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2300 + 1600);
    });

    expect(screen.getByText("$1,892.10")).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("제목과 확인할 점 칩을 보여준다", () => {
    render(<Hero user={null} reducedMotion={true} />);
    expect(screen.getByText("바로 보여요", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("확인할 점", { exact: false })).toBeInTheDocument();
  });
});
