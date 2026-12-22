import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { DesignFilterCounts } from "../dashboard-filters";
import { DesignsToolbar } from "./DesignsToolbar";

const COUNTS: DesignFilterCounts = { all: 5, CRITICAL: 2, WARNING: 1, INFO: 0 };

function renderToolbar(overrides: Record<string, unknown> = {}) {
  const props = {
    counts: COUNTS,
    filter: "all" as const,
    onFilterChange: vi.fn(),
    view: "split" as const,
    onViewChange: vi.fn(),
    sort: "recent" as const,
    onSortChange: vi.fn(),
    ...overrides,
  };
  render(<DesignsToolbar {...props} />);
  return props;
}

describe("DesignsToolbar", () => {
  it("필터 칩에 개수를 같이 보여준다", () => {
    renderToolbar();
    expect(screen.getByRole("button", { name: "전체 5" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "심각 2" })).toBeInTheDocument();
  });

  it("필터 칩을 누르면 onFilterChange가 호출된다", () => {
    const onFilterChange = vi.fn();
    renderToolbar({ onFilterChange });
    fireEvent.click(screen.getByRole("button", { name: "심각 2" }));
    expect(onFilterChange).toHaveBeenCalledWith("CRITICAL");
  });

  it("보기 전환 버튼을 누르면 onViewChange가 호출된다", () => {
    const onViewChange = vi.fn();
    renderToolbar({ onViewChange });
    fireEvent.click(screen.getByRole("button", { name: "표" }));
    expect(onViewChange).toHaveBeenCalledWith("table");
  });

  it("현재 보기 방식 버튼이 aria-pressed=true다", () => {
    renderToolbar({ view: "table" });
    expect(screen.getByRole("button", { name: "표" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "목록+상세" })).toHaveAttribute("aria-pressed", "false");
  });

  it("정렬을 바꾸면 onSortChange가 호출된다", () => {
    const onSortChange = vi.fn();
    renderToolbar({ onSortChange });
    fireEvent.change(screen.getByRole("combobox", { name: "정렬" }), { target: { value: "cost" } });
    expect(onSortChange).toHaveBeenCalledWith("cost");
  });
});
