import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NoticeSection } from "./NoticeSection";

describe("NoticeSection", () => {
  it("제목과 세 가지 계산 기준을 모두 보여준다", () => {
    render(<NoticeSection />);
    expect(screen.getByText("요금은 이렇게 계산해요")).toBeInTheDocument();
    expect(screen.getByText("하한값이에요")).toBeInTheDocument();
    expect(screen.getByText("가격 기준")).toBeInTheDocument();
    expect(screen.getByText("무료 제공량")).toBeInTheDocument();
  });
});
