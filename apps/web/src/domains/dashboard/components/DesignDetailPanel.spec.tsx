import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DesignDetailPanel } from "./DesignDetailPanel";
import { buildArchitecture } from "@/test/fixtures";
import { renderWithQueryClient } from "@/test/render-with-query-client";

describe("DesignDetailPanel", () => {
  it("확인할 점이 없으면 안내 문구를 보여준다", () => {
    renderWithQueryClient(
      <DesignDetailPanel architecture={buildArchitecture({ id: "1", name: "A" })} presets={[]} onDeleteRequest={vi.fn()} />,
    );
    expect(screen.getByText("✓ 지금 규칙으로는 확인할 점이 없어요")).toBeInTheDocument();
  });

  it("확인할 점이 있으면 규칙 ID와 이름을 목록으로 보여준다", () => {
    renderWithQueryClient(
      <DesignDetailPanel
        architecture={buildArchitecture({
          id: "1",
          name: "A",
          validation: {
            passed: false,
            totalCount: 5,
            failedCount: 1,
            worstSeverity: "WARNING",
            failedRules: [{ ruleCode: "NAT-001", name: "NAT 게이트웨이 이중화", severity: "WARNING" }],
          },
        })}
        presets={[]}
        onDeleteRequest={vi.fn()}
      />,
    );
    expect(screen.getByText("확인할 점 1건")).toBeInTheDocument();
    expect(screen.getByText("NAT-001")).toBeInTheDocument();
    expect(screen.getByText("NAT 게이트웨이 이중화")).toBeInTheDocument();
  });

  it("노드 수와 수정 시각을 보여준다", () => {
    renderWithQueryClient(
      <DesignDetailPanel architecture={buildArchitecture({ id: "1", name: "A", nodeCount: 7 })} presets={[]} onDeleteRequest={vi.fn()} />,
    );
    expect(screen.getByText(/노드 7/)).toBeInTheDocument();
  });
});
