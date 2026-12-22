import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Scrollytelling } from "./Scrollytelling";

function mockOffScreenGrid() {
  // 기본 jsdom getBoundingClientRect는 전부 0이라 useScrollyStep의 pickStep이 마지막 단계를
  // 골라버린다. 그리드를 화면 한참 아래로 두면 pickStep이 그냥 빠져서 0번째 단계가 유지된다.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 100000, bottom: 100000 } as DOMRect);
}

function selectStep(container: HTMLElement, index: number, stepCount: number) {
  Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
  Object.defineProperty(window, "innerWidth", { value: 1280, configurable: true });
  const grid = container.querySelector('div[class*="grid-cols-[420px_1fr]"]') as HTMLElement;
  grid.getBoundingClientRect = () => ({ top: 0, bottom: 2000 }) as DOMRect;

  const headings = container.querySelectorAll("h3");
  for (let i = 0; i < stepCount; i += 1) {
    headings[i]!.getBoundingClientRect = () => ({ top: i <= index ? 0 : 900, bottom: i <= index ? 10 : 910 }) as DOMRect;
  }
  window.dispatchEvent(new Event("scroll"));
}

describe("Scrollytelling", () => {
  beforeEach(() => {
    mockOffScreenGrid();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("0번째 단계(기본)에서는 사용 가능한 컴포넌트 팔레트를 보여준다", () => {
    render(<Scrollytelling reducedMotion={true} />);
    expect(screen.getByText("컴포넌트")).toBeInTheDocument();
    expect(screen.getAllByText("사용자").length).toBeGreaterThan(0);
  });

  it("1번째 단계에서는 예상 비용을 보여준다", async () => {
    const { container } = render(<Scrollytelling reducedMotion={true} />);
    selectStep(container, 1, 4);

    await waitFor(() => expect(screen.getByText("예상 비용 · 예시")).toBeInTheDocument());
    expect(screen.getAllByText("CDN").length).toBeGreaterThan(0);
    expect(screen.getByText("계산 대상 10개 중 8개 반영")).toBeInTheDocument();
  });

  it("2번째 단계에서는 시뮬레이션 통계를 보여준다", async () => {
    const { container } = render(<Scrollytelling reducedMotion={true} />);
    selectStep(container, 2, 4);

    await waitFor(() => expect(screen.getByText("시뮬레이션 · 예시 값")).toBeInTheDocument());
    expect(screen.getByText("요청 수")).toBeInTheDocument();
  });

  it("3번째 단계에서는 정적 검증 결과를 보여준다", async () => {
    const { container } = render(<Scrollytelling reducedMotion={true} />);
    selectStep(container, 3, 4);

    await waitFor(() => expect(screen.getByText("14개 규칙 중 11개 통과")).toBeInTheDocument());
    expect(screen.getByRole("link", { name: "전체 규칙 14개 보기 →" })).toHaveAttribute("href", "#rules");
  });
});
