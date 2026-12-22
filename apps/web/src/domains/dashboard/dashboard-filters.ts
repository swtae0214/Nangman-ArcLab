import type { ArchitectureDashboardSummary, RuleSeverity } from "@nangman/shared-types";

export type DesignFilter = "all" | RuleSeverity;
export type DesignSort = "recent" | "name" | "cost" | "issue";

export interface DesignSeverityCounts {
  critCount: number;
  warnCount: number;
  infoCount: number;
}

/** failedRules(규칙별 severity)를 직접 세서 카드/행의 "심각 N · 경고 N · 정보 N" 배지에 쓴다. */
export function countDesignSeverities(architecture: ArchitectureDashboardSummary): DesignSeverityCounts {
  let critCount = 0;
  let warnCount = 0;
  let infoCount = 0;
  for (const rule of architecture.validation.failedRules) {
    if (rule.severity === "CRITICAL") critCount += 1;
    else if (rule.severity === "WARNING") warnCount += 1;
    else if (rule.severity === "INFO") infoCount += 1;
  }
  return { critCount, warnCount, infoCount };
}

/**
 * 필터는 심각도(RuleSeverity: CRITICAL/WARNING/INFO) 3단계로, 프로젝트 전체에서 쓰는
 * severity-colors.ts의 SEVERITY_LABEL/SEVERITY_ORDER와 같은 기준을 따른다(성우 피드백 —
 * 전엔 "심각 있음/경고만/샘플"처럼 다른 기준을 섞어 썼었다).
 *
 * worstSeverity(가장 심각한 문제 하나)가 아니라 "그 심각도의 위반이 하나라도 있는지"로
 * 판단한다 — worstSeverity 기준이면, 심각+정보가 같이 있는 설계를 "정보" 필터에서 찾을 수
 * 없어서(심각이 더 심해서 worst가 CRITICAL이 되니까) 상단의 "확인할 점" 합계(심각/경고/정보를
 * 전부 더한 값)와 필터 결과가 안 맞는 버그가 있었다(성우가 발견).
 */
export function filterDesigns(
  architectures: ArchitectureDashboardSummary[],
  query: string,
  filter: DesignFilter,
): ArchitectureDashboardSummary[] {
  const normalizedQuery = query.trim().toLowerCase();
  return architectures.filter((architecture) => {
    if (normalizedQuery && !architecture.name.toLowerCase().includes(normalizedQuery)) return false;
    if (filter === "all") return true;
    return architecture.validation.failedRules.some((rule) => rule.severity === filter);
  });
}

/**
 * "샘플" 배지 — 전엔 이름이 "샘플 "로 시작하는지로 판단해서, 사용자가 직접 그 접두사로 이름을
 * 지으면 오판하는 버그가 있었다(성우가 발견). 지금은 생성 시점에 저장되는 architecture.isSample
 * 값을 그대로 쓴다 — "샘플로 시작하기"에서 만든 것만 true다.
 */
export function isSampleDesign(architecture: ArchitectureDashboardSummary): boolean {
  return architecture.isSample;
}

export interface DesignFilterCounts {
  all: number;
  CRITICAL: number;
  WARNING: number;
  INFO: number;
}

/** 필터 칩에 붙는 개수 배지 — filterDesigns와 같은 기준(심각도별 멤버십)으로 센다. 검색어는
 * 적용하지 않고 전체 목록 기준으로 센다. */
export function countDesignsByFilter(architectures: ArchitectureDashboardSummary[]): DesignFilterCounts {
  const counts: DesignFilterCounts = { all: architectures.length, CRITICAL: 0, WARNING: 0, INFO: 0 };
  for (const architecture of architectures) {
    const { critCount, warnCount, infoCount } = countDesignSeverities(architecture);
    if (critCount > 0) counts.CRITICAL += 1;
    if (warnCount > 0) counts.WARNING += 1;
    if (infoCount > 0) counts.INFO += 1;
  }
  return counts;
}

function compareByIssueCount(a: ArchitectureDashboardSummary, b: ArchitectureDashboardSummary): number {
  const countsA = countDesignSeverities(a);
  const countsB = countDesignSeverities(b);
  const scoreA = countsA.critCount * 100 + countsA.warnCount * 10 + countsA.infoCount;
  const scoreB = countsB.critCount * 100 + countsB.warnCount * 10 + countsB.infoCount;
  return scoreB - scoreA;
}

export function sortDesigns(architectures: ArchitectureDashboardSummary[], sort: DesignSort): ArchitectureDashboardSummary[] {
  const sorted = [...architectures];
  if (sort === "recent") {
    sorted.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  } else if (sort === "name") {
    sorted.sort((a, b) => a.name.localeCompare(b.name, "ko"));
  } else if (sort === "issue") {
    sorted.sort(compareByIssueCount);
  }
  // "cost" 정렬은 비용이 프리셋 카탈로그가 있어야 계산되는 값이라, 호출하는 쪽(컴포넌트)에서
  // 미리 계산한 비용 맵을 받아 정렬한다(sortDesignsByCost 참고) — 이 함수는 손대지 않는다.
  return sorted;
}

/** "비용 높은순"은 카드마다 계산한 월 비용(숫자, presets 필요)이 있어야 정렬할 수 있어서 별도 함수로 뺐다. */
export function sortDesignsByCost(
  architectures: ArchitectureDashboardSummary[],
  costByArchitectureId: ReadonlyMap<string, number>,
): ArchitectureDashboardSummary[] {
  return [...architectures].sort(
    (a, b) => (costByArchitectureId.get(b.id) ?? 0) - (costByArchitectureId.get(a.id) ?? 0),
  );
}

/**
 * Architecture는 (userId, name) 조합이 DB에서 유니크(schema.prisma)라, 같은 이름으로 또
 * 만들면 그대로 실패한다. "샘플로 시작하기"를 두 번째 누르면 항상 같은 이름으로 생성을 시도해서
 * 조용히 실패하고 버튼이 반응 없는 것처럼 보이는 버그가 있었다(성우가 발견) — 생성 전에 이름이
 * 이미 쓰이고 있으면 "이름 (2)", "이름 (3)"...처럼 다음으로 비어 있는 이름을 먼저 찾아서 쓴다.
 */
export function getNextAvailableDesignName(baseName: string, existingNames: readonly string[]): string {
  const taken = new Set(existingNames);
  if (!taken.has(baseName)) return baseName;
  let suffix = 2;
  while (taken.has(`${baseName} (${suffix})`)) {
    suffix += 1;
  }
  return `${baseName} (${suffix})`;
}

/**
 * 샘플을 다시 불러오기 전에 "이전에 이 샘플로 만든 설계가 있는지" 확인할 때 쓴다. 이름이 정확히
 * 같은 것만 찾는다("(2)" 같은 붙은 변형은 보지 않는다) — 샘플로 만든 뒤 사용자가 내용을 고쳐서
 * 이름까지 바꿨을 수도 있는데, 그런 경우까지 "이전 이력"으로 잡으면 오히려 혼란스러워서다
 * (성우 피드백). 이름을 안 바꾼 원본만 정확히 잡아낸다.
 */
export function findDesignByExactName<T extends { name: string }>(name: string, architectures: readonly T[]): T | undefined {
  return architectures.find((architecture) => architecture.name === name);
}
