import type { ArchitectureDashboardSummary } from "@nangman/shared-types";

/** 대시보드 컴포넌트 테스트에서 공통으로 쓰는 최소 ArchitectureDashboardSummary — dashboard-filters.spec.ts의 패턴을 그대로 따른다. */
export function buildArchitecture(
  overrides: Partial<ArchitectureDashboardSummary> & { id: string; name: string },
): ArchitectureDashboardSummary {
  return {
    isPublic: false,
    isSample: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    nodeCount: 1,
    validation: { passed: true, totalCount: 5, failedCount: 0, worstSeverity: null, failedRules: [] },
    latestSimulation: null,
    graph: { nodes: [], edges: [] },
    ...overrides,
  };
}
