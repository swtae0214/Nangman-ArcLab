import type { ArchitectureDashboardSummary } from "@nangman/shared-types";
import { describe, expect, it } from "vitest";
import {
  countDesignSeverities,
  countDesignsByFilter,
  filterDesigns,
  findDesignByExactName,
  getNextAvailableDesignName,
  isSampleDesign,
  sortDesigns,
  sortDesignsByCost,
} from "./dashboard-filters";

function design(overrides: Partial<ArchitectureDashboardSummary> & { id: string; name: string }): ArchitectureDashboardSummary {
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

describe("countDesignSeverities", () => {
  it("failedRules를 severity별로 센다", () => {
    const d = design({
      id: "1",
      name: "a",
      validation: {
        passed: false,
        totalCount: 5,
        failedCount: 3,
        worstSeverity: "CRITICAL",
        failedRules: [
          { ruleCode: "X", name: "x", severity: "CRITICAL" },
          { ruleCode: "Y", name: "y", severity: "WARNING" },
          { ruleCode: "Z", name: "z", severity: "WARNING" },
        ],
      },
    });
    expect(countDesignSeverities(d)).toEqual({ critCount: 1, warnCount: 2, infoCount: 0 });
  });
});

describe("filterDesigns", () => {
  const crit = design({
    id: "1",
    name: "심각있음",
    validation: { passed: false, totalCount: 5, failedCount: 1, worstSeverity: "CRITICAL", failedRules: [{ ruleCode: "X", name: "x", severity: "CRITICAL" }] },
  });
  const warn = design({
    id: "2",
    name: "경고만",
    validation: { passed: false, totalCount: 5, failedCount: 1, worstSeverity: "WARNING", failedRules: [{ ruleCode: "Y", name: "y", severity: "WARNING" }] },
  });
  const info = design({
    id: "3",
    name: "정보만",
    validation: { passed: false, totalCount: 5, failedCount: 1, worstSeverity: "INFO", failedRules: [{ ruleCode: "Z", name: "z", severity: "INFO" }] },
  });
  // 심각+정보가 같이 있는 설계 — worstSeverity는 CRITICAL이지만, "정보" 필터에서도 찾을 수 있어야 한다.
  const critAndInfo = design({
    id: "4",
    name: "심각과정보",
    validation: {
      passed: false,
      totalCount: 5,
      failedCount: 2,
      worstSeverity: "CRITICAL",
      failedRules: [
        { ruleCode: "X", name: "x", severity: "CRITICAL" },
        { ruleCode: "Z", name: "z", severity: "INFO" },
      ],
    },
  });
  const all = [crit, warn, info, critAndInfo];

  it("filter: CRITICAL은 심각 위반이 하나라도 있는 것", () => {
    expect(filterDesigns(all, "", "CRITICAL")).toEqual([crit, critAndInfo]);
  });
  it("filter: WARNING은 경고 위반이 하나라도 있는 것", () => {
    expect(filterDesigns(all, "", "WARNING")).toEqual([warn]);
  });
  it("filter: INFO는 정보 위반이 하나라도 있는 것 — worstSeverity가 더 심각해도(CRITICAL 등) 포함된다", () => {
    expect(filterDesigns(all, "", "INFO")).toEqual([info, critAndInfo]);
  });
  it("검색어로 이름을 대소문자 구분 없이 걸러낸다", () => {
    expect(filterDesigns(all, "심각", "all")).toEqual([crit, critAndInfo]);
  });
});

describe("countDesignsByFilter", () => {
  it("전체/심각/경고/정보 개수를 심각도별 멤버십 기준으로 센다(하나의 설계가 여러 칸에 같이 잡힐 수 있다)", () => {
    const crit = design({
      id: "1",
      name: "심각있음",
      validation: { passed: false, totalCount: 5, failedCount: 1, worstSeverity: "CRITICAL", failedRules: [{ ruleCode: "X", name: "x", severity: "CRITICAL" }] },
    });
    const warn = design({
      id: "2",
      name: "경고만",
      validation: { passed: false, totalCount: 5, failedCount: 1, worstSeverity: "WARNING", failedRules: [{ ruleCode: "Y", name: "y", severity: "WARNING" }] },
    });
    const critAndInfo = design({
      id: "3",
      name: "심각과정보",
      validation: {
        passed: false,
        totalCount: 5,
        failedCount: 2,
        worstSeverity: "CRITICAL",
        failedRules: [
          { ruleCode: "X", name: "x", severity: "CRITICAL" },
          { ruleCode: "Z", name: "z", severity: "INFO" },
        ],
      },
    });
    const clean = design({ id: "4", name: "문제없음" });
    expect(countDesignsByFilter([crit, warn, critAndInfo, clean])).toEqual({ all: 4, CRITICAL: 2, WARNING: 1, INFO: 1 });
  });
});

describe("isSampleDesign", () => {
  it("isSample 플래그를 그대로 읽는다 — 이름이 '샘플 '로 시작해도 플래그가 false면 샘플이 아니다", () => {
    expect(isSampleDesign(design({ id: "1", name: "샘플 3-Tier 아키텍처", isSample: true }))).toBe(true);
    expect(isSampleDesign(design({ id: "2", name: "내 아키텍처", isSample: false }))).toBe(false);
    expect(isSampleDesign(design({ id: "3", name: "샘플이라고 지은 내 설계", isSample: false }))).toBe(false);
  });
});

describe("sortDesigns", () => {
  const old = design({ id: "1", name: "나", updatedAt: "2026-01-01T00:00:00.000Z" });
  const recent = design({ id: "2", name: "가", updatedAt: "2026-06-01T00:00:00.000Z" });

  it("recent: 최근 수정순(내림차순)", () => {
    expect(sortDesigns([old, recent], "recent")).toEqual([recent, old]);
  });
  it("name: 한글 로케일 정렬", () => {
    expect(sortDesigns([old, recent], "name")).toEqual([recent, old]);
  });
  it("issue: 심각*10+경고 내림차순", () => {
    const high = design({
      id: "3",
      name: "다",
      validation: { passed: false, totalCount: 5, failedCount: 1, worstSeverity: "CRITICAL", failedRules: [{ ruleCode: "X", name: "x", severity: "CRITICAL" }] },
    });
    const low = design({ id: "4", name: "라" });
    expect(sortDesigns([low, high], "issue")).toEqual([high, low]);
  });
});

describe("sortDesignsByCost", () => {
  it("전달된 비용 맵 기준 내림차순", () => {
    const a = design({ id: "1", name: "a" });
    const b = design({ id: "2", name: "b" });
    const costs = new Map([
      ["1", 10],
      ["2", 100],
    ]);
    expect(sortDesignsByCost([a, b], costs)).toEqual([b, a]);
  });
});

describe("findDesignByExactName", () => {
  it("이름이 정확히 같은 것만 찾는다 — '(2)'가 붙은 변형은 못 찾는다", () => {
    const original = { name: "샘플 컨테이너 서비스" };
    const renamed = { name: "우리 회사 아키텍처" };
    const copy2 = { name: "샘플 컨테이너 서비스 (2)" };
    expect(findDesignByExactName("샘플 컨테이너 서비스", [renamed, copy2])).toBeUndefined();
    expect(findDesignByExactName("샘플 컨테이너 서비스", [renamed, original, copy2])).toBe(original);
  });
});

describe("getNextAvailableDesignName", () => {
  it("이름이 안 쓰이고 있으면 그대로 돌려준다", () => {
    expect(getNextAvailableDesignName("샘플 3-Tier 웹 서비스", [])).toBe("샘플 3-Tier 웹 서비스");
  });
  it("이름이 이미 있으면 (2)를 붙인다", () => {
    expect(getNextAvailableDesignName("샘플 3-Tier 웹 서비스", ["샘플 3-Tier 웹 서비스"])).toBe("샘플 3-Tier 웹 서비스 (2)");
  });
  it("(2)까지도 있으면 (3)으로 넘어간다", () => {
    expect(
      getNextAvailableDesignName("샘플 3-Tier 웹 서비스", ["샘플 3-Tier 웹 서비스", "샘플 3-Tier 웹 서비스 (2)"]),
    ).toBe("샘플 3-Tier 웹 서비스 (3)");
  });
});
