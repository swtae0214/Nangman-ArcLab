import type { ArchitectureValidationReport } from './validation.js';
import type { ComponentType } from './architecture.js';

/** component_presets 카탈로그 — 컴포넌트 타입별 처리 능력(μ) 추정치. */
export interface ComponentPresetCatalogItem {
  code: string;
  componentType: ComponentType;
  displayName: string;
  /**
   * 1단계: 비용 프리셋과 시뮬레이션 처리 능력(capacity)을 분리하기 위해 optional로 바꿨다 — 비용만
   * 알고 처리량 근거는 아직 없는 타입(Aurora/DocumentDB/Redshift/OpenSearch 등)은 이 값을 비워
   * 두고, 시뮬레이션 엔진(apps/api의 resolveMuRps)이 기존 폴백(타입별 기본 프리셋 → 그래도 없으면
   * 임시값 100 RPS + 경고)으로 그대로 처리하게 한다. 이 프리셋을 고른다고 해서 시뮬레이션 결과가
   * 바뀌지 않는다.
   */
  serviceRateRps?: number;
  sourceNote: string;
  /** AWS Price List Bulk API로 수집한 온디맨드 시간당 요금(USD). 아직 수집되지 않았으면 undefined. */
  hourlyUsd?: number;
  /** hourlyUsd * 730시간으로 어림잡은 월간 비용(USD). */
  monthlyCostUsd?: number;
  /** 가격을 조회한 AWS 리전 코드 (예: "us-east-1"). */
  awsRegion?: string;
  /** 가격 데이터의 출처/주의사항 설명 (예: "AWS Price List Bulk API (온디맨드, 교육용 근사치 — 실제 청구와 다를 수 있어요)"). */
  pricingSourceNote?: string;
  /** F5: 이 가격을 수집한 시각(ISO) — 비용 탭의 "가격 기준일" 표시에 쓴다. */
  pricingFetchedAt?: string;
}

export interface NodeCapacityPreviewRequest {
  presetCode: string;
  instanceCount: number;
  expectedRps: number;
}

/**
 * 3단계에서 설계한 단일 노드 M/M/c(Erlang C) 계산 결과.
 * isSaturated가 true면 대기시간이 수학적으로 무한대라 JSON으로 표현할 수 없어 null로 내려온다 —
 * 화면에서는 반드시 isSaturated를 먼저 확인하고 null을 "포화 상태"로 보여줘야 한다.
 */
export interface NodeCapacityPreviewResult {
  lambdaRps: number;
  muRps: number;
  instanceCount: number;
  rho: number;
  isSaturated: boolean;
  waitProbability: number;
  avgQueueLength: number | null;
  avgWaitTimeMs: number | null;
  avgLatencyMs: number | null;
  throughputRps: number;
}

/** failure_scenarios 카탈로그. */
export interface FailureScenarioCatalogItem {
  code: string;
  displayName: string;
  description: string;
  defaultDurationSec: number;
}

export interface CreateSimulationRunRequest {
  targetAvailability: number;
  expectedRps: number;
  failureScenarioCode?: string;
  failureDurationSec?: number;
  observationPeriodSec: number;
  /** 18단계: failureScenarioCode가 "IAM 역할 차단"(IAM_ROLE_BLOCKED)일 때만 쓴다 — 어느 IAM
   *  역할 노드를 차단할지 가리키는 id. 그래프에 IAM 노드가 여러 개 있을 수 있어서, 이 시나리오만
   *  컴포넌트 타입이 아니라 특정 노드를 추가로 골라야 한다. */
  targetNodeId?: string;
}

/** 5단계에서 설계한 노드/구간별 큐잉 계산 결과. */
export interface SimulationNodeMetric {
  nodeId: string;
  nodeType: ComponentType;
  lambdaRps: number;
  muRps: number;
  instanceCount: number;
  rho: number;
  isSaturated: boolean;
  avgLatencyMs: number | null;
  throughputRps: number;
}

export interface SimulationPhaseResult {
  nodeMetrics: SimulationNodeMetric[];
  /** 경로 위 어느 한 곳이라도 포화 상태면 유한한 지연시간을 말할 수 없어 null이 된다. */
  endToEndLatencyMs: number | null;
  /** 경로 전체의 실제 처리량 — 포화된 구간이 있으면 그 한계치(c·μ), 없으면 들어온 요청량 그대로. */
  throughputRps: number;
}

export interface SimulationRunResult {
  id: string;
  createdAt: string;
  input: CreateSimulationRunRequest;
  validation: ArchitectureValidationReport;
  baseline: SimulationPhaseResult;
  duringFailure: SimulationPhaseResult | null;
  /** 관찰 기간 대비, 장애 구간 동안의 처리량 저하까지 반영한 가용성 추정치(%). */
  estimatedAvailabilityPercent: number;
  /** F2: 이 실행 당시 그래프 스냅샷을 기준으로 어림잡은 월 예상 비용(USD). 가격 미지원 노드는 제외한 합계. */
  estimatedMonthlyCostUsd: number;
  /** 프리셋 미지정 등으로 기본값/가정을 사용했을 때 알려주는 문구. */
  warnings: string[];
  /** 실패한 검증 규칙을 바탕으로 만든 개선 제안 (6단계). */
  suggestions: string[];
}

export interface SimulationRunSummary {
  id: string;
  createdAt: string;
  targetAvailability: number;
  expectedRps: number;
  estimatedAvailabilityPercent: number;
  validationPassed: boolean;
  /** F2: 이 실행 당시 그래프 스냅샷을 기준으로 어림잡은 월 예상 비용(USD). 가격 미지원 노드는 제외한 합계. */
  estimatedMonthlyCostUsd: number;
  /** B9: 실행 이력 목록에서 "이 행이 다른 행과 뭐가 다른지" 구분하려고 — 장애 시나리오 없이 돌렸으면 undefined. */
  failureScenarioCode?: string;
  /** 18단계: "IAM 역할 차단"일 때 어느 역할을 차단했는지 — 역할이 여러 개인 그래프에서 이력 목록이
   *  전부 "IAM 역할 차단"으로만 보여 구분이 안 되던 문제를 고치기 위함. 그래프 노드 id라서, 그 노드가
   *  나중에 삭제되면 더 이상 가리키는 대상이 없을 수 있다. */
  targetNodeId?: string;
}
