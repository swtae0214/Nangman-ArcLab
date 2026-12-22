import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SeverityChip } from "./SeverityChip";

describe("SeverityChip", () => {
  it("심각도 라벨과 개수를 같이 보여준다", () => {
    render(<SeverityChip severity="CRITICAL" count={3} />);
    expect(screen.getByText("심각 3")).toBeInTheDocument();
  });

  it("경고/정보 심각도도 각각의 라벨로 보여준다", () => {
    render(
      <>
        <SeverityChip severity="WARNING" count={1} />
        <SeverityChip severity="INFO" count={2} />
      </>,
    );
    expect(screen.getByText("경고 1")).toBeInTheDocument();
    expect(screen.getByText("정보 2")).toBeInTheDocument();
  });
});
