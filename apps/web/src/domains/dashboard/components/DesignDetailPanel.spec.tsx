import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DesignDetailPanel } from "./DesignDetailPanel";
import { buildArchitecture } from "@/test/fixtures";
import { renderWithQueryClient } from "@/test/render-with-query-client";
import * as api from "@/lib/api";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  updateArchitecture: vi.fn(),
  duplicateArchitecture: vi.fn(),
}));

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

  it("'⋯' 메뉴에서 이름 바꾸기를 눌러 이름을 바꾸면 updateArchitecture가 호출된다", async () => {
    vi.mocked(api.updateArchitecture).mockResolvedValue(buildArchitecture({ id: "1", name: "새 이름" }));
    renderWithQueryClient(
      <DesignDetailPanel architecture={buildArchitecture({ id: "1", name: "A" })} presets={[]} onDeleteRequest={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "더보기" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "이름 바꾸기" }));
    fireEvent.change(screen.getByLabelText("새 이름"), { target: { value: "새 이름" } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => expect(api.updateArchitecture).toHaveBeenCalledWith("1", { name: "새 이름" }));
  });

  it("'⋯' 메뉴에서 복제를 누르면 duplicateArchitecture가 호출된다", async () => {
    vi.mocked(api.duplicateArchitecture).mockResolvedValue(buildArchitecture({ id: "2", name: "A 복제본" }));
    renderWithQueryClient(
      <DesignDetailPanel architecture={buildArchitecture({ id: "1", name: "A" })} presets={[]} onDeleteRequest={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "더보기" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "복제" }));

    await waitFor(() => expect(api.duplicateArchitecture).toHaveBeenCalledWith("1"));
  });
});
