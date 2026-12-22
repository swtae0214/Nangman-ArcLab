import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VoyageBand } from "./VoyageBand";

describe("VoyageBand", () => {
  it("문구와 부제를 보여준다", () => {
    render(<VoyageBand reducedMotion={true} />);
    expect(screen.getByText("낭만")).toBeInTheDocument();
    expect(screen.getByText("구성도를 그리고, 비용과 약점을 확인하는 첫 항해를 함께해요.")).toBeInTheDocument();
  });

  it("reducedMotion이면 단어가 아직 밝혀지지 않은 상태로 렌더된다", () => {
    render(<VoyageBand reducedMotion={true} />);
    const firstWord = screen.getByText("그대의");
    expect(firstWord).not.toHaveClass("bp-on");
  });
});
