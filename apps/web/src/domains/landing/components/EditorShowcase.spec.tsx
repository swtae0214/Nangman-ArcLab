import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EditorShowcase } from "./EditorShowcase";

describe("EditorShowcase", () => {
  it("제목, 설명, 캡션을 보여준다", () => {
    render(<EditorShowcase reducedMotion={false} />);
    expect(screen.getByText("실제 편집기 화면이에요")).toBeInTheDocument();
    expect(screen.getByText("샘플 3-Tier 구성")).toBeInTheDocument();
    expect(screen.getByText("월 $1,892.10 이상")).toBeInTheDocument();
    expect(screen.getByText("계산 대상 10개 중 8개 반영")).toBeInTheDocument();
  });

  it("편집기 화면 스크린샷을 alt 텍스트와 함께 보여준다", () => {
    render(<EditorShowcase reducedMotion={true} />);
    expect(screen.getByAltText("편집기 화면: 왼쪽 구성도 캔버스, 오른쪽 예상 비용 패널")).toBeInTheDocument();
  });
});
