import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ArchitectureDashboardSummary, ArchitectureGraph, ComponentPresetCatalogItem } from "@nangman/shared-types";
import { DesignTable } from "./DesignTable";
import { buildArchitecture } from "@/test/fixtures";
import { renderWithQueryClient } from "@/test/render-with-query-client";

const PRESETS: ComponentPresetCatalogItem[] = [
  {
    code: "ec2-t3-medium",
    componentType: "WEB_SERVER",
    displayName: "EC2 t3.medium",
    serviceRateRps: 150,
    monthlyCostUsd: 30,
    sourceNote: "",
  },
];

const GRAPH_WITH_ONE_NODE: ArchitectureGraph = {
  nodes: [{ id: "web1", type: "WEB_SERVER", position: { x: 0, y: 0 }, data: { label: "웹 서버", presetCode: "ec2-t3-medium" } }],
  edges: [],
};

function renderTable(architectures: ArchitectureDashboardSummary[], overrides: Record<string, unknown> = {}) {
  const props = {
    architectures,
    presets: PRESETS,
    isSelectionMode: false,
    selectedIds: new Set<string>(),
    onToggleSelect: vi.fn(),
    onToggleSelectAll: vi.fn(),
    onDeleteRequest: vi.fn(),
    ...overrides,
  };
  renderWithQueryClient(<DesignTable {...props} />);
  return props;
}

describe("DesignTable", () => {
  it("확인할 점이 없으면 '확인할 점 없음'을 보여준다", () => {
    renderTable([buildArchitecture({ id: "1", name: "A", graph: GRAPH_WITH_ONE_NODE })]);
    expect(screen.getByText("✓ 확인할 점 없음")).toBeInTheDocument();
  });

  it("확인할 점이 있으면 심각도 칩을 보여준다", () => {
    renderTable([
      buildArchitecture({
        id: "1",
        name: "A",
        graph: GRAPH_WITH_ONE_NODE,
        validation: {
          passed: false,
          totalCount: 5,
          failedCount: 1,
          worstSeverity: "CRITICAL",
          failedRules: [{ ruleCode: "SPOF-001", name: "단일 장애점", severity: "CRITICAL" }],
        },
      }),
    ]);
    expect(screen.getByText(/심각 1/)).toBeInTheDocument();
  });

  it("선택 모드가 아니면 체크박스를 안 보여준다", () => {
    renderTable([buildArchitecture({ id: "1", name: "A" })]);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("선택 모드면 헤더에 전체 선택 체크박스가 생기고, 누르면 onToggleSelectAll이 호출된다", () => {
    const onToggleSelectAll = vi.fn();
    renderTable([buildArchitecture({ id: "1", name: "A" })], { isSelectionMode: true, onToggleSelectAll });
    fireEvent.click(screen.getByRole("checkbox", { name: "전체 선택" }));
    expect(onToggleSelectAll).toHaveBeenCalledTimes(1);
  });

  it("행 체크박스를 누르면 onToggleSelect가 해당 id로 호출된다", () => {
    const onToggleSelect = vi.fn();
    renderTable([buildArchitecture({ id: "1", name: "A" })], { isSelectionMode: true, onToggleSelect });
    fireEvent.click(screen.getByRole("checkbox", { name: "A 선택" }));
    expect(onToggleSelect).toHaveBeenCalledWith("1");
  });
});
