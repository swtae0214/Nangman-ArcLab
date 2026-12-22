import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ArchitectureDashboardSummary } from "@nangman/shared-types";
import { DesignList } from "./DesignList";
import { buildArchitecture } from "@/test/fixtures";

function renderList(architectures: ArchitectureDashboardSummary[], overrides: Record<string, unknown> = {}) {
  const props = {
    architectures,
    presets: [],
    isSelectionMode: false,
    selectedIds: new Set<string>(),
    onToggleSelect: vi.fn(),
    detailId: null,
    onSelectDetail: vi.fn(),
    onOpen: vi.fn(),
    onStartBlank: vi.fn(),
    ...overrides,
  };
  render(<DesignList {...props} />);
  return props;
}

describe("DesignList", () => {
  it("설계 이름과 샘플 뱃지를 보여준다", () => {
    renderList([buildArchitecture({ id: "1", name: "샘플 3-Tier", isSample: true })]);
    expect(screen.getByText("샘플 3-Tier")).toBeInTheDocument();
    expect(screen.getByText("샘플")).toBeInTheDocument();
  });

  it("선택 모드가 아니면 체크박스를 안 보여준다", () => {
    renderList([buildArchitecture({ id: "1", name: "A" })], { isSelectionMode: false });
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("선택 모드면 체크박스를 누를 때 onToggleSelect만 호출되고 onSelectDetail은 호출 안 된다", () => {
    const onSelectDetail = vi.fn();
    const onToggleSelect = vi.fn();
    renderList([buildArchitecture({ id: "1", name: "A" })], { isSelectionMode: true, onSelectDetail, onToggleSelect });
    fireEvent.click(screen.getByRole("checkbox"));
    expect(onToggleSelect).toHaveBeenCalledWith("1");
    expect(onSelectDetail).not.toHaveBeenCalled();
  });

  it("행을 클릭하면 onSelectDetail이 호출된다", () => {
    const onSelectDetail = vi.fn();
    renderList([buildArchitecture({ id: "1", name: "A" })], { onSelectDetail });
    fireEvent.click(screen.getByText("A"));
    expect(onSelectDetail).toHaveBeenCalledWith("1");
  });

  it("행을 더블클릭하면 onOpen이 호출된다", () => {
    const onOpen = vi.fn();
    renderList([buildArchitecture({ id: "1", name: "A" })], { onOpen });
    fireEvent.doubleClick(screen.getByText("A"));
    expect(onOpen).toHaveBeenCalledWith("1");
  });

  it("'+ 빈 캔버스에서 시작'을 누르면 onStartBlank가 호출된다", () => {
    const onStartBlank = vi.fn();
    renderList([], { onStartBlank });
    fireEvent.click(screen.getByRole("button", { name: /빈 캔버스에서 시작/ }));
    expect(onStartBlank).toHaveBeenCalled();
  });
});
