import { COST_RELEVANT_TYPES, normalizeInstanceCount, PRESET_SELECTABLE_TYPES } from "@nangman/shared-types";
import type { ComponentPresetCatalogItem, ComponentType } from "@nangman/shared-types";
import type { FlowEdge, FlowNode } from "./types";
import { computeDirectToUserNodeIds, countOutgoingEdges, countSnsHttpSubscribers } from "./traffic-rps";
import {
  computeAlbCost,
  computeApiGatewayCost,
  computeAppRunnerCost,
  computeCdnCost,
  computeDynamoDbCost,
  computeFargateCost,
  computeFirehoseCost,
  computeGlobalAcceleratorCost,
  computeInternetEgressCost,
  computeKinesisDataStreamsCost,
  computeLambdaCost,
  computeNatGatewayCost,
  computeRoute53Cost,
  computeS3Cost,
  computeSnsCost,
  computeSqsCost,
  computeWafCost,
  DEFAULT_ALB_REQUESTS_PER_CONNECTION,
  DEFAULT_API_GATEWAY_TYPE,
  DEFAULT_APP_RUNNER_MAX_CONCURRENCY,
  DEFAULT_APP_RUNNER_MIN_INSTANCE_COUNT,
  DEFAULT_DYNAMODB_CONSISTENCY,
  DEFAULT_DYNAMODB_ITEM_SIZE_KB,
  DEFAULT_DYNAMODB_WRITE_RATIO_PERCENT,
  DEFAULT_ENTRY_AVG_RESPONSE_SIZE_KB,
  DEFAULT_FIREHOSE_AVG_RECORD_SIZE_KB,
  DEFAULT_FIREHOSE_BUFFER_SIZE_MB,
  DEFAULT_FIREHOSE_PARTITION_KEY_COUNT,
  DEFAULT_KINESIS_AVG_RECORD_SIZE_KB,
  DEFAULT_LAMBDA_ARCHITECTURE,
  DEFAULT_LAMBDA_AVG_DURATION_MS,
  DEFAULT_LAMBDA_MEMORY_MB,
  DEFAULT_NAT_AVG_PAYLOAD_KB_PER_CALL,
  DEFAULT_S3_PUT_RATIO_PERCENT,
  DEFAULT_S3_STORAGE_CLASS,
  DEFAULT_SQS_QUEUE_TYPE,
  DEFAULT_SQS_REQUESTS_PER_MESSAGE,
  DEFAULT_WAF_RULE_COUNT,
} from "./usage-based-cost";

export { COST_RELEVANT_TYPES, normalizeInstanceCount, PRESET_SELECTABLE_TYPES };

/**
 * 0단계: 비용 표시가 CostPanel/LeafNode/헤더 배지 세 곳에서 각자 `.toFixed(2)`를 불러서 큰 금액이
 * "$49218.85"처럼 천 단위 구분 없이 보이던 문제 — 금액을 보여주는 곳은 전부 이 함수 하나로 통일한다.
 */
export function formatMonthlyCostUsd(amountUsd: number): string {
  return amountUsd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * PRESET_SELECTABLE_TYPES/COST_RELEVANT_TYPES는 packages/shared-types/component-tiers.ts로
 * 옮겼다(2단계) — apps/api의 cost.util.ts(시뮬레이션/What-if가 쓰는 비용 추정)가 같은 목록을
 * 따로 하드코딩해서 들고 있다가 1단계(A1 타입 추가)를 놓쳤던 드리프트 버그를 막기 위해서다.
 * 이 파일은 바로 위에서 다시 내보내기만 해서, 기존에 이 파일에서 가져다 쓰던 코드는 그대로 동작한다.
 */

/** 1단계(A1): 프로비저닝 인스턴스 시간당 요금만 반영하는 타입 — 스토리지/IOPS/백업/서버리스 모드는 뺐다고 라인에 고정 문구로 밝힌다. */
const A1_TYPES: ComponentType[] = ["AURORA", "AURORA_REPLICA", "DOCUMENT_DB", "DOCUMENT_DB_REPLICA", "REDSHIFT", "OPENSEARCH"];
const A1_EXCLUDED_ITEMS_NOTE = "스토리지·IOPS·백업·서버리스 모드 요금 미반영(인스턴스 시간당 요금만 포함)";

/**
 * 4단계: Lambda 비용 계산이 반영하지 않는 항목 — Provisioned Concurrency/임시 스토리지/데이터
 * 전송은 이번에(2026-12-15) 구현 완료되어 빠졌다. SnapStart는 활성화해도 추가 요금이 거의 없고
 * (AWS 2024년 요금제 변경), Lambda@Edge는 이 캔버스에 별도 컴포넌트 타입이 없어서 범위 밖이다.
 * API Gateway는 5단계(2026-12-16)에서 자체 비용 계산이 생겨서 더 이상 여기 해당하지 않는다.
 */
const LAMBDA_EXCLUDED_ITEMS_NOTE_BASE = "SnapStart·Lambda@Edge 요금 미반영";

/**
 * 성우 결정(2026-12-11): CDN/Lambda의 무료 제공량은 "계정 하나 = 이 다이어그램 하나"인 개인/학습용
 * 전제에서는 반영하는 쪽이 더 정확한 추정이지만, 그 계정이 이 다이어그램 밖에서 이미 무료 제공량을
 * 썼을 수 있다는 불확실성은 여전히 남는다 — 그래서 isPartial로 표시해 전체 합계의 "하한값" 배지가
 * 같이 켜지게 한다(행 바로 아래 문구만으로는 놓칠 수 있어서).
 */
const CDN_FREE_TIER_PARTIAL_NOTE =
  "프리티어(월 1TB 전송 + 1천만 요청) 반영됨 — 계정별로 이미 다른 용도로 쓴 프리티어가 있으면 실제 청구액은 더 클 수 있어요";
const LAMBDA_FREE_TIER_PARTIAL_NOTE =
  "프리티어(월 100만 요청 + 40만 GB-초) 반영됨 — 계정별로 이미 다른 용도로 쓴 프리티어가 있으면 실제 청구액은 더 클 수 있어요";
/**
 * 4단계: AWS 공식 정책상 "Provisioned Concurrency를 켠 함수는 상시 무료 제공량 대상에서 빠진다" —
 * 그래서 이 경우 프리티어 문구 대신 이걸 쓴다. 또한 프로비전 구간 중 실제 호출된 실행 시간은 AWS가
 * 더 싼 할인 단가를 적용하는데, 이 계산기는 그 구간 분리를 모델링하지 않고 평소 단가를 그대로 써서
 * 보수적으로(실제보다 약간 높게) 계산한다는 점도 같이 알린다.
 */
const LAMBDA_PROVISIONED_CONCURRENCY_PARTIAL_NOTE =
  "Provisioned Concurrency 사용 중 — AWS 정책상 프리티어 미적용 · 프로비전 구간 전용 할인 단가는 반영 안 하고 평소 단가로 보수적으로 계산했어요";
/** NAT와 같은 문구 — 고정 요금이 없는 타입(CDN/Lambda)에서 트래픽이 0이면 "계산 안 됨"이 아니라 "정말 0"임을 분명히 한다. */
const NO_TRAFFIC_PARTIAL_NOTE = "트래픽 연결 없음: 처리량 0";

/**
 * 4단계: CDN 없이 사용자에게 직접 응답하는 경로에 인터넷 아웃바운드 전송 요금을 추가 구성요소로
 * 얹는 대상 타입 — 지금 비용 계산이 있는 타입 중 USER와 바로 연결될 수 있는 것만 넣는다.
 * API_GATEWAY는 5단계에서, ECS(EC2 launch type — WEB_SERVER와 같은 프리셋 기반 비용)는 6단계에서,
 * APP_RUNNER는 7단계에서, ELASTIC_BEANSTALK(ECS와 같은 이유)는 8단계에서 기본 비용 계산이 생기면서
 * 여기도 추가했다. 10단계: S3도 추가했다 — 정적 자산을 버킷에서 바로 서빙하는(CDN 없이 USER와
 * 직접 연결하는) 구성이 흔해서다. DynamoDB/SQS/SNS는 일반적으로 사용자에게 직접 응답을 내려주는
 * 구조가 아니라서(데이터 저장소/메시징 백엔드) 넣지 않았다.
 */
const INTERNET_EGRESS_ELIGIBLE_TYPES: ComponentType[] = [
  "LOAD_BALANCER",
  "WEB_SERVER",
  "FARGATE",
  "LAMBDA",
  "API_GATEWAY",
  "ECS",
  "APP_RUNNER",
  "ELASTIC_BEANSTALK",
  "S3",
];
const INTERNET_EGRESS_PARTIAL_NOTE =
  "프리티어(월 100GB, 계정 전체 공유) 반영됨 — 다른 서비스가 이미 이 프리티어를 썼으면 실제 청구액은 더 클 수 있어요";

/**
 * 0단계(비용 커버리지 표시): AWS가 이 리소스 자체에는 원래 요금을 부과하지 않는 타입 — "아직 가격을
 * 못 구했다"(미지원)와는 다르다. 비용 탭의 "계산 대상 N개 중 M개 반영" 분모에서 제외한다.
 * 6단계: ECS(컨테이너 노드), 8단계: ELASTIC_BEANSTALK는 이제 WEB_SERVER와 같은 EC2 프리셋 기반
 * 비용이 계산돼서(PRESET_SELECTABLE_TYPES 참고) 여기서 뺐다 — ECS_SERVICE(논리적 그룹, 과금 없음)와는
 * 다른 타입이다.
 */
export const COST_FREE_TYPES: ComponentType[] = [
  "USER",
  "AUTO_SCALING_GROUP",
  "MULTI_AZ_GROUP",
  "MULTI_REGION_GROUP",
  "GENERIC_GROUP",
  "REGION",
  "AWS_CLOUD",
  "VPC",
  "PUBLIC_SUBNET",
  "PRIVATE_SUBNET",
  "AVAILABILITY_ZONE",
  "CORPORATE_DATACENTER",
  "INTERNET_GATEWAY",
  "TARGET_GROUP",
  "ECS_SERVICE",
  "IAM",
  "TEXT_BOX",
  "CLOUDFORMATION",
];

/**
 * F5: monthlyCostUsd가 없을 때, 비용 탭이 "프리셋을 고르면 계산돼요"/"가격 데이터가 아직 없어요"/
 * "아직 지원하지 않음" 세 그룹으로 나눠서 보여주기 위한 이유 코드. 타입을 하드코딩해서 나누지 않고
 * "왜 못 구했는지"로 나누는 이유: CDN도 입구 노드에 평균 응답 크기만 채우면 계산되는 등, 타입만으로는
 * 못 가른다. "not-supported"는 0단계에서 추가 — COST_RELEVANT_TYPES에 아직 없는 타입(Lambda,
 * DynamoDB, S3 등)이 여기 해당한다.
 */
export type CostUnresolvedReason = "needs-preset" | "needs-input" | "not-supported";

/**
 * 1단계: "비용 = Σ(수량 × 단가)" 커널 — 기존 6개 타입(프리셋 1개 = 구성요소 1개)은 지금과 똑같은
 * 결과가 나오게, 여러 구성요소가 필요한 타입(2단계 Fargate의 vCPU-시간+GB-시간 등)은 이 배열에
 * 항목을 추가하는 식으로 확장한다. monthlyCostUsd는 항상 이 배열(있으면)의 subtotalUsd 합과 같다.
 */
export interface CostComponent {
  /** 예: "인스턴스-시간", "vCPU-시간", "GB-시간". */
  label: string;
  quantity: number;
  unitCostUsd: number;
  subtotalUsd: number;
}

export interface NodeCostLine {
  nodeId: string;
  label: string;
  type: ComponentType;
  presetDisplayName?: string;
  /** 프리셋/사용량 계산 중 하나로든 값이 나왔으면 있다(완전 반영이든 일부만 반영이든). */
  monthlyCostUsd?: number;
  /** monthlyCostUsd를 이룬 구성요소 — 있으면 monthlyCostUsd는 이 배열 subtotalUsd의 합과 같다. */
  components?: CostComponent[];
  /** true면 monthlyCostUsd가 "일부만 반영된" 값이다(예: ALB 고정 요금만, LCU 미반영). */
  isPartial?: boolean;
  /** isPartial일 때 그 이유를 한 줄로 — 행에 그대로 표시한다. */
  partialNote?: string;
  /** monthlyCostUsd가 있어도 반영 안 된 항목이 있을 때(1단계 A1: 스토리지/IOPS/백업 등) 한 줄로 — 행에 그대로 표시한다. */
  excludedItemsNote?: string;
  /** monthlyCostUsd가 없을 때만 있다 — 비용 탭이 이걸로 그룹을 나눈다. */
  unresolvedReason?: CostUnresolvedReason;
  /** unresolvedReason이 있을 때, 그 이유를 한 줄로 — 행에 그대로 표시한다. */
  unresolvedNote?: string;
  /** true면 이 타입은 AWS가 원래 요금을 부과하지 않는다 — "계산 대상" 분모·막대·총합에서 전부 뺀다. */
  costFree?: boolean;
  /** costFree일 때 그 이유를 한 줄로 — 행에 그대로 표시한다. */
  costFreeNote?: string;
  /**
   * 4단계: ALB가 "LCU 미반영, 고정 요금만 반영"(연결당 평균 요청 수 없이 acceptPartialCost로 계속
   * 계산) 상태일 때만 true — CostPanel의 "끄기" 버튼이 isPartial 전체가 아니라 이 경우에만 떠야
   * 한다. isPartial이 인터넷 아웃바운드 전송 프리티어 때문에도 켜질 수 있게 되면서(withInternetEgressComponent),
   * "ALB면서 isPartial"만으로는 버튼이 떠야 할 때를 더 이상 구분할 수 없어서 따로 뒀다.
   */
  albIsPartialCostFallback?: boolean;
}

export interface ArchitectureCostSummary {
  lines: NodeCostLine[];
  totalMonthlyCostUsd: number;
  /** true면 totalMonthlyCostUsd가 "최소(하한값)"다 — 라인 중 하나라도 미반영이거나 일부만 반영됐을 때. */
  isLowerBound: boolean;
  /** monthlyCostUsd가 있는(완전 반영 + 일부 반영 포함) 라인 수 — "N개 중 M개 반영" 배지의 분자. */
  resolvedCount: number;
  /**
   * 0단계: "계산 대상" 분모 — costFree 타입을 뺀 라인 수(= lines.length - costFree 라인 수). 비용 탭이
   * "계산 대상 {eligibleCount}개 중 {resolvedCount}개 반영"으로 쓴다.
   */
  eligibleCount: number;
  /** 가격 데이터의 대표 기준일(ISO)·리전 — 비용 탭 하단 각주("가격 기준일 ...")에 쓴다. */
  pricingFetchedAt?: string;
  pricingRegion?: string;
  /**
   * F5: CDN/LOAD_BALANCER 비용이 쓰는 "전체 트래픽" 가정 — 입력의 단일 출처는 USER 노드라서,
   * 비용 탭은 이 값을 읽기 전용으로 보여주고 "사용자 노드에서 수정" 링크만 제공한다(규칙 1).
   */
  assumptionUserNodeId?: string;
  assumptionAvgRps?: number;
  assumptionAvgResponseSizeKb?: number;
  /** F7(A4): true면 위 응답 크기가 사용자가 직접 넣은 값이 아니라 기본값(2.6KB)이다. */
  assumptionAvgResponseSizeIsDefault?: boolean;
  /**
   * 2단계 후속: "비용에 영향을 주는 주요 가정" — 지금 계산 결과에 실제로 반영된 가정만 담는다
   * (코드가 실제로 하는 동작만 적는다는 원칙). CDN/ALB가 캔버스에 없거나 아직 계산되지 않았으면
   * 해당 가정은 목록에 안 나온다. ALB는 코드에 무료 제공량(750시간/월) 로직이 없어서 여기 안 넣는다.
   */
  costAssumptions: { label: string; note: string }[];
}

/** 프리셋 코드 -> 프리셋 조회를 노드별로 반복하지 않도록 미리 맵으로 만든다. */
function toPresetMap(presets: ComponentPresetCatalogItem[]): Map<string, ComponentPresetCatalogItem> {
  return new Map(presets.map((preset) => [preset.code, preset]));
}

interface CostOutcome {
  monthlyCostUsd?: number;
  components?: CostComponent[];
  isPartial?: boolean;
  partialNote?: string;
  excludedItemsNote?: string;
  unresolvedReason?: CostUnresolvedReason;
  unresolvedNote?: string;
  albIsPartialCostFallback?: boolean;
}

/** 1단계: 비용 커널의 기본 형태 — 구성요소 배열의 subtotalUsd 합이 항상 monthlyCostUsd다. */
function sumComponents(components: CostComponent[]): number {
  return components.reduce((sum, component) => sum + component.subtotalUsd, 0);
}

/**
 * F4/F5: CDN/LOAD_BALANCER는 프리셋이 아니라 트래픽(RPS) 기반 사용량 과금이라 node.data의
 * cdnCacheHitRatioPercent/albConnectionReuse 등을 읽어 usage-based-cost.ts로 계산한다. CDN의
 * 평균 응답 크기는 USER(입구) 노드 하나에만 저장되는 전역 가정이라 여기서 같이 찾아서 넘긴다.
 */
function computeUsageBasedOutcome(node: FlowNode, nodes: FlowNode[], rpsByNodeId?: ReadonlyMap<string, number>): CostOutcome {
  const rps = rpsByNodeId?.get(node.id);
  if (rps === undefined) {
    return { unresolvedReason: "needs-input", unresolvedNote: "연결된 경로가 없어서 계산할 수 없어요" };
  }

  if (node.type === "CDN") {
    // F7(A4): 평균 응답 크기를 안 정했으면 기본값(2.6KB, 시안 기준)으로 계산한다 — 더는 입력을
    // 기다리며 "계산 불가"로 막지 않는다.
    const avgResponseSizeKb = nodes.find((candidate) => candidate.type === "USER")?.data.entryAvgResponseSizeKb ?? DEFAULT_ENTRY_AVG_RESPONSE_SIZE_KB;
    const monthlyCostUsd = computeCdnCost({ rps, avgResponseSizeKb }).monthlyCostUsd;
    return rps === 0
      ? { monthlyCostUsd, isPartial: true, partialNote: NO_TRAFFIC_PARTIAL_NOTE }
      : { monthlyCostUsd, isPartial: true, partialNote: CDN_FREE_TIER_PARTIAL_NOTE };
  }

  if (node.type === "LOAD_BALANCER") {
    // F7(A4): 연결당 평균 요청 수를 안 정했으면 기본값(1000, Nginx 기준)으로 계산한다.
    const result = computeAlbCost({
      rps,
      connectionReuse: node.data.albConnectionReuse ?? true,
      requestsPerConnection: node.data.albRequestsPerConnection ?? DEFAULT_ALB_REQUESTS_PER_CONNECTION,
      acceptPartialCost: node.data.albAcceptPartialCost,
    });
    if (!result) {
      return { unresolvedReason: "needs-input", unresolvedNote: "연결당 평균 요청 수를 입력하면 계산돼요" };
    }
    return result.isPartial
      ? { monthlyCostUsd: result.monthlyCostUsd, isPartial: true, partialNote: "LCU 요금 미반영(고정 요금만)", albIsPartialCostFallback: true }
      : { monthlyCostUsd: result.monthlyCostUsd };
  }

  return { unresolvedReason: "needs-input", unresolvedNote: "가격 데이터가 아직 없어요" };
}

/**
 * 2단계: FARGATE는 프리셋이 아니라 vCPU/메모리 조합을 직접 고르는 usage-based 과금이라 preset
 * 분기와 별도로 둔다 — 조합을 아직 안 골랐으면 "needs-input"(ALB/CDN의 "needs-input"과 같은
 * 그룹에 묶인다), 골랐으면 두 구성요소(vCPU-시간/GB-시간)로 나눈 CostComponent를 만든다.
 */
function computeFargateOutcome(node: FlowNode): CostOutcome {
  const { fargateVcpu, fargateMemoryGb } = node.data;
  if (fargateVcpu === undefined || fargateMemoryGb === undefined) {
    return { unresolvedReason: "needs-input", unresolvedNote: "vCPU·메모리를 고르면 계산돼요" };
  }

  const taskCount = normalizeInstanceCount(node.data.instanceCount);
  const hasPublicIp = node.data.fargatePublicIp ?? false;
  const ephemeralStorageGb = node.data.fargateEphemeralStorageGb;
  const cost = computeFargateCost({ vcpu: fargateVcpu, memoryGb: fargateMemoryGb, taskCount, hasPublicIp, ephemeralStorageGb });
  const components: CostComponent[] = [
    { label: "vCPU-시간", quantity: fargateVcpu * taskCount, unitCostUsd: cost.vcpuMonthlyCostUsd / (fargateVcpu * taskCount), subtotalUsd: cost.vcpuMonthlyCostUsd },
    { label: "GB-시간", quantity: fargateMemoryGb * taskCount, unitCostUsd: cost.memoryMonthlyCostUsd / (fargateMemoryGb * taskCount), subtotalUsd: cost.memoryMonthlyCostUsd },
  ];
  if (cost.publicIpMonthlyCostUsd > 0) {
    components.push({ label: "퍼블릭 IPv4", quantity: taskCount, unitCostUsd: cost.publicIpMonthlyCostUsd / taskCount, subtotalUsd: cost.publicIpMonthlyCostUsd });
  }
  if (cost.ephemeralStorageMonthlyCostUsd > 0) {
    components.push({ label: "임시 스토리지 초과분", quantity: taskCount, unitCostUsd: cost.ephemeralStorageMonthlyCostUsd / taskCount, subtotalUsd: cost.ephemeralStorageMonthlyCostUsd });
  }
  return { monthlyCostUsd: sumComponents(components), components };
}

/**
 * 3단계: NAT Gateway는 "노드로 들어오는 RPS(node.in)"가 아예 없어도(= 이 노드로 향하는 트래픽
 * 선이 없어도) 시간당 고정 요금은 계속 붙기 때문에, CDN/ALB처럼 rps가 없으면 "needs-input"으로
 * 막지 않고 0으로 보고 계속 계산한다 — 대신 그 사실을 partialNote로 눈에 보이게 알린다(성우
 * 피드백 2026-12-09: "트래픽 연결 없음: 처리량 0, 시간당 요금만 반영").
 */
function computeNatGatewayOutcome(node: FlowNode, rpsByNodeId?: ReadonlyMap<string, number>): CostOutcome {
  const rps = rpsByNodeId?.get(node.id) ?? 0;
  const avgPayloadKbPerCall = node.data.natAvgPayloadKbPerCall ?? DEFAULT_NAT_AVG_PAYLOAD_KB_PER_CALL;
  const result = computeNatGatewayCost({ rps, avgPayloadKbPerCall });

  const components: CostComponent[] = [
    { label: "NAT Gateway-시간", quantity: 1, unitCostUsd: result.hourlyMonthlyCostUsd, subtotalUsd: result.hourlyMonthlyCostUsd },
    {
      label: "데이터 처리(GB)",
      quantity: result.monthlyProcessedGb,
      unitCostUsd: result.monthlyProcessedGb > 0 ? result.dataProcessingMonthlyCostUsd / result.monthlyProcessedGb : 0,
      subtotalUsd: result.dataProcessingMonthlyCostUsd,
    },
  ];

  const excludedItemsNote = `월 처리량 약 ${result.monthlyProcessedGb.toLocaleString()}GB(가정) · AZ 간 전송 요금 미반영 · 인터넷 데이터 전송(Out) 요금 미반영(NAT 처리 요금과 별개)`;

  return {
    monthlyCostUsd: sumComponents(components),
    components,
    excludedItemsNote,
    ...(rps === 0 ? { isPartial: true, partialNote: "트래픽 연결 없음: 처리량 0, 시간당 요금만 반영" } : {}),
  };
}

/**
 * 3단계: Lambda는 NAT Gateway와 달리 고정 요금이 없어서, 들어오는 RPS가 0이면 실제로 $0이 맞다.
 * 다만 "계산을 못 해서 빠졌다"와 "정말 트래픽이 없어서 0원이다"를 구분해 보여줘야 해서 NAT와 같은
 * 방식으로 partialNote를 쓴다. instanceCount는 곱하지 않는다(Lambda는 자동 확장이라 "몇 대"라는
 * 개념이 없음 — NAT와 동일).
 */
function computeLambdaOutcome(node: FlowNode, rpsByNodeId?: ReadonlyMap<string, number>): CostOutcome {
  const rps = rpsByNodeId?.get(node.id) ?? 0;
  const memoryMb = node.data.lambdaMemoryMb ?? DEFAULT_LAMBDA_MEMORY_MB;
  const avgDurationMs = node.data.lambdaAvgDurationMs ?? DEFAULT_LAMBDA_AVG_DURATION_MS;
  const architecture = node.data.lambdaArchitecture ?? DEFAULT_LAMBDA_ARCHITECTURE;
  const provisionedConcurrency = node.data.lambdaProvisionedConcurrency;
  const ephemeralStorageMb = node.data.lambdaEphemeralStorageMb;
  const result = computeLambdaCost({ rps, memoryMb, avgDurationMs, architecture, provisionedConcurrency, ephemeralStorageMb });

  const components: CostComponent[] = [
    {
      label: "요청",
      quantity: result.monthlyInvocations,
      unitCostUsd: result.monthlyInvocations > 0 ? result.requestCostUsd / result.monthlyInvocations : 0,
      subtotalUsd: result.requestCostUsd,
    },
    {
      label: "실행 시간(GB-초)",
      quantity: result.monthlyGbSeconds,
      unitCostUsd: result.monthlyGbSeconds > 0 ? result.durationCostUsd / result.monthlyGbSeconds : 0,
      subtotalUsd: result.durationCostUsd,
    },
  ];
  if (result.provisionedConcurrencyCostUsd > 0) {
    components.push({
      label: "프로비전된 동시성",
      quantity: provisionedConcurrency ?? 0,
      unitCostUsd: provisionedConcurrency ? result.provisionedConcurrencyCostUsd / provisionedConcurrency : 0,
      subtotalUsd: result.provisionedConcurrencyCostUsd,
    });
  }
  if (result.ephemeralStorageCostUsd > 0) {
    components.push({
      label: "임시 스토리지 초과분",
      quantity: 1,
      unitCostUsd: result.ephemeralStorageCostUsd,
      subtotalUsd: result.ephemeralStorageCostUsd,
    });
  }

  const excludedItemsNote = `월 약 ${Math.round(result.monthlyInvocations).toLocaleString()}건 호출(가정) · ${LAMBDA_EXCLUDED_ITEMS_NOTE_BASE}`;

  const partialNote = result.freeTierSkippedForProvisionedConcurrency
    ? LAMBDA_PROVISIONED_CONCURRENCY_PARTIAL_NOTE
    : rps === 0
      ? NO_TRAFFIC_PARTIAL_NOTE
      : LAMBDA_FREE_TIER_PARTIAL_NOTE;

  return {
    monthlyCostUsd: sumComponents(components),
    components,
    excludedItemsNote,
    isPartial: true,
    partialNote,
  };
}

const API_GATEWAY_EXCLUDED_ITEMS_NOTE =
  "WebSocket API·캐싱·Private API(PrivateLink) 요금 미반영 · 무료 제공량(월 100만 건, 가입 후 12개월 한정) 미반영";

/**
 * 5단계: API Gateway는 NAT/Lambda처럼 고정 요금이 없어서, 들어오는 RPS가 0이면 실제로 $0이 맞다
 * (NO_TRAFFIC_PARTIAL_NOTE로 "계산 안 됨"과 구분한다). 무료 제공량은 가입 후 12개월만 적용되는
 * 한시적 혜택이라 상시 가정할 수 없어 반영하지 않으므로(usage-based-cost.ts 주석 참고), 트래픽이
 * 있을 때는 Lambda/CDN과 달리 "일부만 반영됨"이 아니라 그 자체로 완결된 값이다.
 */
function computeApiGatewayOutcome(node: FlowNode, rpsByNodeId?: ReadonlyMap<string, number>): CostOutcome {
  const rps = rpsByNodeId?.get(node.id) ?? 0;
  const apiType = node.data.apiGatewayType ?? DEFAULT_API_GATEWAY_TYPE;
  const result = computeApiGatewayCost({ rps, apiType });

  const components: CostComponent[] = [
    {
      label: "요청",
      quantity: result.monthlyRequests,
      unitCostUsd: result.monthlyRequests > 0 ? result.monthlyCostUsd / result.monthlyRequests : 0,
      subtotalUsd: result.monthlyCostUsd,
    },
  ];

  const excludedItemsNote = `월 약 ${Math.round(result.monthlyRequests).toLocaleString()}건 요청(가정, ${apiType} API) · ${API_GATEWAY_EXCLUDED_ITEMS_NOTE}`;

  return {
    monthlyCostUsd: sumComponents(components),
    components,
    excludedItemsNote,
    ...(rps === 0 ? { isPartial: true, partialNote: NO_TRAFFIC_PARTIAL_NOTE } : {}),
  };
}

const APP_RUNNER_EXCLUDED_ITEMS_NOTE = "빌드 시간(분당)·자동 배포 월 고정 요금(파이프라인당) 미반영";

/**
 * 7단계: App Runner는 FARGATE처럼 vCPU/메모리를 아직 안 골랐으면 "needs-input"이다. 골랐으면
 * NAT_GATEWAY처럼 트래픽이 없어도(rps 0) 최소 인스턴스(Provisioned)는 계속 떠 있어서 비용이
 * 실제로 $0이 아니다 — "트래픽 없음"이어도 isPartial을 켜지 않는다(NAT Gateway와 같은 이유).
 */
function computeAppRunnerOutcome(node: FlowNode, rpsByNodeId?: ReadonlyMap<string, number>): CostOutcome {
  const { appRunnerVcpu, appRunnerMemoryGb } = node.data;
  if (appRunnerVcpu === undefined || appRunnerMemoryGb === undefined) {
    return { unresolvedReason: "needs-input", unresolvedNote: "vCPU·메모리를 고르면 계산돼요" };
  }

  const rps = rpsByNodeId?.get(node.id) ?? 0;
  const minInstanceCount = node.data.appRunnerMinInstanceCount ?? DEFAULT_APP_RUNNER_MIN_INSTANCE_COUNT;
  const maxConcurrency = node.data.appRunnerMaxConcurrency ?? DEFAULT_APP_RUNNER_MAX_CONCURRENCY;
  const result = computeAppRunnerCost({ rps, vcpu: appRunnerVcpu, memoryGb: appRunnerMemoryGb, minInstanceCount, maxConcurrency });

  const components: CostComponent[] = [
    {
      label: "vCPU-시간(Active)",
      quantity: appRunnerVcpu * result.activeInstanceCount,
      unitCostUsd: result.activeInstanceCount > 0 ? result.vcpuMonthlyCostUsd / (appRunnerVcpu * result.activeInstanceCount) : 0,
      subtotalUsd: result.vcpuMonthlyCostUsd,
    },
    {
      label: "GB-시간(Active+Provisioned)",
      quantity: appRunnerMemoryGb * result.billedMemoryInstanceCount,
      unitCostUsd: result.billedMemoryInstanceCount > 0 ? result.memoryMonthlyCostUsd / (appRunnerMemoryGb * result.billedMemoryInstanceCount) : 0,
      subtotalUsd: result.memoryMonthlyCostUsd,
    },
  ];

  const excludedItemsNote = `처리 중 인스턴스 ${result.activeInstanceCount}개(동시성 ${maxConcurrency}건/인스턴스 가정) · 최소 인스턴스 ${minInstanceCount}개 · ${APP_RUNNER_EXCLUDED_ITEMS_NOTE}`;

  return {
    monthlyCostUsd: sumComponents(components),
    components,
    excludedItemsNote,
  };
}

const DYNAMODB_EXCLUDED_ITEMS_NOTE = "트랜잭션 읽기/쓰기(단가 2배)·Provisioned 모드·백업·PITR·Streams·Global Tables 요금 미반영";

/**
 * 9단계: DynamoDB(On-Demand)는 API Gateway처럼 고정 요금이 없어서 rps가 0이면 쓰기/읽기 요금은
 * 실제로 $0이 맞다. 다만 스토리지를 입력해뒀으면 트래픽이 없어도 스토리지 요금은 계속 붙기 때문에,
 * NAT Gateway와 같은 이유로 rps가 없어도 "needs-input"으로 막지 않고 0으로 보고 계속 계산한다.
 */
function computeDynamoDbOutcome(node: FlowNode, rpsByNodeId?: ReadonlyMap<string, number>): CostOutcome {
  const rps = rpsByNodeId?.get(node.id) ?? 0;
  const itemSizeKb = node.data.dynamoDbItemSizeKb ?? DEFAULT_DYNAMODB_ITEM_SIZE_KB;
  const writeRatioPercent = node.data.dynamoDbWriteRatioPercent ?? DEFAULT_DYNAMODB_WRITE_RATIO_PERCENT;
  const consistency = node.data.dynamoDbConsistency ?? DEFAULT_DYNAMODB_CONSISTENCY;
  const storageGb = node.data.dynamoDbStorageGb;
  const result = computeDynamoDbCost({ rps, itemSizeKb, writeRatioPercent, consistency, storageGb });

  const components: CostComponent[] = [
    {
      label: "쓰기 요청 단위(WRU)",
      quantity: result.monthlyWriteRequestUnits,
      unitCostUsd: result.monthlyWriteRequestUnits > 0 ? result.writeMonthlyCostUsd / result.monthlyWriteRequestUnits : 0,
      subtotalUsd: result.writeMonthlyCostUsd,
    },
    {
      label: "읽기 요청 단위(RRU)",
      quantity: result.monthlyReadRequestUnits,
      unitCostUsd: result.monthlyReadRequestUnits > 0 ? result.readMonthlyCostUsd / result.monthlyReadRequestUnits : 0,
      subtotalUsd: result.readMonthlyCostUsd,
    },
  ];
  if (result.storageMonthlyCostUsd > 0) {
    components.push({
      label: "스토리지(GB-월, 25GB 무료 제외)",
      quantity: result.billableStorageGb,
      unitCostUsd: result.billableStorageGb > 0 ? result.storageMonthlyCostUsd / result.billableStorageGb : 0,
      subtotalUsd: result.storageMonthlyCostUsd,
    });
  }

  const excludedItemsNote = `아이템 크기 ${itemSizeKb}KB·쓰기 비율 ${writeRatioPercent}%·${consistency === "STRONG" ? "강한" : "최종"} 일관성(가정) · ${DYNAMODB_EXCLUDED_ITEMS_NOTE}`;

  return {
    monthlyCostUsd: sumComponents(components),
    components,
    excludedItemsNote,
    ...(rps === 0 && storageGb === undefined ? { isPartial: true, partialNote: NO_TRAFFIC_PARTIAL_NOTE } : {}),
  };
}

const S3_EXCLUDED_ITEMS_NOTE =
  "Glacier 검색(Retrieval) 요금·최소 90일 저장 보장 조기 삭제 수수료·버전 관리·복제·Intelligent-Tiering 요금 미반영";

/**
 * 10단계: S3는 DynamoDB와 같은 이유로 rps가 0이어도 스토리지를 입력해뒀으면 스토리지 요금은
 * 계속 붙기 때문에 "needs-input"으로 막지 않고 0으로 보고 계속 계산한다.
 */
function computeS3Outcome(node: FlowNode, rpsByNodeId?: ReadonlyMap<string, number>): CostOutcome {
  const rps = rpsByNodeId?.get(node.id) ?? 0;
  const storageClass = node.data.s3StorageClass ?? DEFAULT_S3_STORAGE_CLASS;
  const putRatioPercent = node.data.s3PutRatioPercent ?? DEFAULT_S3_PUT_RATIO_PERCENT;
  const storageGb = node.data.s3StorageGb;
  const result = computeS3Cost({ rps, storageClass, putRatioPercent, storageGb });

  const monthlyRequests = result.monthlyPutRequests + result.monthlyGetRequests;
  const components: CostComponent[] = [
    {
      label: "요청(PUT/GET)",
      quantity: monthlyRequests,
      unitCostUsd: monthlyRequests > 0 ? result.requestMonthlyCostUsd / monthlyRequests : 0,
      subtotalUsd: result.requestMonthlyCostUsd,
    },
  ];
  if (result.storageMonthlyCostUsd > 0) {
    components.push({
      label: "스토리지(GB-월)",
      quantity: storageGb ?? 0,
      unitCostUsd: storageGb && storageGb > 0 ? result.storageMonthlyCostUsd / storageGb : 0,
      subtotalUsd: result.storageMonthlyCostUsd,
    });
  }

  const excludedItemsNote = `스토리지 클래스 ${storageClass}·PUT/COPY/POST/LIST 비율 ${putRatioPercent}%(가정) · ${S3_EXCLUDED_ITEMS_NOTE}`;

  return {
    monthlyCostUsd: sumComponents(components),
    components,
    excludedItemsNote,
    ...(rps === 0 && storageGb === undefined ? { isPartial: true, partialNote: NO_TRAFFIC_PARTIAL_NOTE } : {}),
  };
}

const SQS_EXCLUDED_ITEMS_NOTE = "긴 폴링 요금 차이·FIFO 하이 처리량 모드·데이터 전송 요금 미반영";

/**
 * 10단계: SQS는 API Gateway처럼 고정 요금이 없어서 메시지 RPS가 0이면 실제로 $0이 맞다.
 */
function computeSqsOutcome(node: FlowNode, rpsByNodeId?: ReadonlyMap<string, number>): CostOutcome {
  const messageRps = rpsByNodeId?.get(node.id) ?? 0;
  const queueType = node.data.sqsQueueType ?? DEFAULT_SQS_QUEUE_TYPE;
  const requestsPerMessage = node.data.sqsRequestsPerMessage ?? DEFAULT_SQS_REQUESTS_PER_MESSAGE;
  const result = computeSqsCost({ messageRps, queueType, requestsPerMessage });

  const components: CostComponent[] = [
    {
      label: "요청",
      quantity: result.billableRequests,
      unitCostUsd: result.billableRequests > 0 ? result.monthlyCostUsd / result.billableRequests : 0,
      subtotalUsd: result.monthlyCostUsd,
    },
  ];

  const excludedItemsNote = `큐 종류 ${queueType}·메시지당 요청 수 ${requestsPerMessage}건(가정) · ${SQS_EXCLUDED_ITEMS_NOTE}`;

  return {
    monthlyCostUsd: sumComponents(components),
    components,
    excludedItemsNote,
    ...(messageRps === 0 ? { isPartial: true, partialNote: NO_TRAFFIC_PARTIAL_NOTE } : {}),
  };
}

const SNS_EXCLUDED_ITEMS_NOTE =
  "이메일·SMS·모바일 푸시 구독 요금 미반영(SQS/Lambda로 가는 선만 무료로 자동 판단, 그 외 연결은 전부 HTTP/HTTPS 유료로 간주)";

/**
 * 10단계: SNS는 API Gateway/SQS처럼 고정 요금이 없어서 발행 RPS가 0이면 실제로 $0이 맞다.
 * 구독자 프로토콜은 사용자가 직접 입력하지 않고, 이 토픽에서 나가는 선이 가리키는 노드 타입을 보고
 * SQS/LAMBDA면 무료, 그 외면 HTTP/HTTPS 유료로 자동 판단한다(성우와 합의한 설계).
 */
function computeSnsOutcome(node: FlowNode, nodes: FlowNode[], edges: FlowEdge[], rpsByNodeId?: ReadonlyMap<string, number>): CostOutcome {
  const publishRps = rpsByNodeId?.get(node.id) ?? 0;
  const httpSubscriberCount = countSnsHttpSubscribers(node.id, nodes, edges);
  const result = computeSnsCost({ publishRps, httpSubscriberCount });

  const components: CostComponent[] = [
    {
      label: "발행 요청",
      quantity: result.billablePublishRequests,
      unitCostUsd: result.billablePublishRequests > 0 ? result.publishMonthlyCostUsd / result.billablePublishRequests : 0,
      subtotalUsd: result.publishMonthlyCostUsd,
    },
  ];
  if (result.deliveryMonthlyCostUsd > 0) {
    components.push({
      label: "HTTP/HTTPS 전달",
      quantity: result.billableHttpDeliveries,
      unitCostUsd: result.billableHttpDeliveries > 0 ? result.deliveryMonthlyCostUsd / result.billableHttpDeliveries : 0,
      subtotalUsd: result.deliveryMonthlyCostUsd,
    });
  }

  const excludedItemsNote = `HTTP/HTTPS 구독자 ${httpSubscriberCount}개(연결된 선 기준 자동 판단) · ${SNS_EXCLUDED_ITEMS_NOTE}`;

  return {
    monthlyCostUsd: sumComponents(components),
    components,
    excludedItemsNote,
    ...(publishRps === 0 ? { isPartial: true, partialNote: NO_TRAFFIC_PARTIAL_NOTE } : {}),
  };
}

const ROUTE53_EXCLUDED_ITEMS_NOTE =
  "호스팅 영역 1개 고정(직접 입력 불가, TODO) · 라우팅 정책(지연 시간 기반/지리적/가중치)별 쿼리 요금 차이 미반영(표준 쿼리 요금만 적용) · 상태 확인(Health Check) 요금 미반영";

/**
 * 11단계: Route 53은 NAT Gateway와 같은 이유로 호스팅 영역 월 고정 요금이 항상 붙기 때문에,
 * 들어오는 쿼리 RPS가 없어도(rps 0) "needs-input"으로 막지 않고 0으로 보고 계속 계산한다.
 */
function computeRoute53Outcome(node: FlowNode, rpsByNodeId?: ReadonlyMap<string, number>): CostOutcome {
  const queryRps = rpsByNodeId?.get(node.id) ?? 0;
  const result = computeRoute53Cost({ queryRps });

  const components: CostComponent[] = [
    { label: "호스팅 영역", quantity: 1, unitCostUsd: result.hostedZoneMonthlyCostUsd, subtotalUsd: result.hostedZoneMonthlyCostUsd },
    {
      label: "표준 쿼리",
      quantity: result.monthlyQueries,
      unitCostUsd: result.monthlyQueries > 0 ? result.queryMonthlyCostUsd / result.monthlyQueries : 0,
      subtotalUsd: result.queryMonthlyCostUsd,
    },
  ];

  return {
    monthlyCostUsd: sumComponents(components),
    components,
    excludedItemsNote: ROUTE53_EXCLUDED_ITEMS_NOTE,
    ...(queryRps === 0 ? { isPartial: true, partialNote: "트래픽 연결 없음: 쿼리 0건, 호스팅 영역 요금만 반영" } : {}),
  };
}

const WAF_EXCLUDED_ITEMS_NOTE = "Bot Control·계정 사기 방지(Fraud Control)·CAPTCHA/Challenge 추가 요금 미반영";

/**
 * 11단계: WAF는 NAT Gateway와 같은 이유로 Web ACL 월 고정 요금(+ 규칙 요금)이 항상 붙기 때문에,
 * 들어오는 요청 RPS가 없어도(rps 0) "needs-input"으로 막지 않고 0으로 보고 계속 계산한다.
 */
function computeWafOutcome(node: FlowNode, rpsByNodeId?: ReadonlyMap<string, number>): CostOutcome {
  const rps = rpsByNodeId?.get(node.id) ?? 0;
  const ruleCount = node.data.wafRuleCount ?? DEFAULT_WAF_RULE_COUNT;
  const result = computeWafCost({ rps, ruleCount });

  const components: CostComponent[] = [
    { label: "Web ACL", quantity: 1, unitCostUsd: result.webAclMonthlyCostUsd, subtotalUsd: result.webAclMonthlyCostUsd },
    { label: "규칙", quantity: ruleCount, unitCostUsd: ruleCount > 0 ? result.ruleMonthlyCostUsd / ruleCount : 0, subtotalUsd: result.ruleMonthlyCostUsd },
    {
      label: "요청 처리",
      quantity: result.monthlyRequests,
      unitCostUsd: result.monthlyRequests > 0 ? result.requestMonthlyCostUsd / result.monthlyRequests : 0,
      subtotalUsd: result.requestMonthlyCostUsd,
    },
  ];

  const excludedItemsNote = `규칙 ${ruleCount}개(직접 입력) · ${WAF_EXCLUDED_ITEMS_NOTE}`;

  return {
    monthlyCostUsd: sumComponents(components),
    components,
    excludedItemsNote,
    ...(rps === 0 ? { isPartial: true, partialNote: "트래픽 연결 없음: 요청 0건, Web ACL·규칙 요금만 반영" } : {}),
  };
}

const GLOBAL_ACCELERATOR_EXCLUDED_ITEMS_NOTE = "데이터 전송 프리미엄(리전 쌍별 GB당 요금) 미반영(고정 시간당 요금만 반영)";

/**
 * 11단계: Global Accelerator는 트래픽과 무관한 순수 시간당 고정 요금만 반영한다 — rps를 아예
 * 보지 않는다(NAT Gateway의 "시간당 요금"과 비슷하지만, 데이터 처리량 비례 구성요소가 아예 없다).
 */
function computeGlobalAcceleratorOutcome(): CostOutcome {
  const result = computeGlobalAcceleratorCost();
  const components: CostComponent[] = [
    { label: "액셀러레이터-시간", quantity: 1, unitCostUsd: result.monthlyCostUsd, subtotalUsd: result.monthlyCostUsd },
  ];

  return {
    monthlyCostUsd: sumComponents(components),
    components,
    excludedItemsNote: GLOBAL_ACCELERATOR_EXCLUDED_ITEMS_NOTE,
  };
}

const KINESIS_EXCLUDED_ITEMS_NOTE =
  "확장 보관(1~7일)·장기 보관(7일 초과) 요금 미반영(기본 24시간 보관은 무료) · Enhanced Fan-Out 전용 처리량·Advantage/신규 Channel(S3·S3 Tables 목적지) 요금 미반영";

/**
 * 12단계: Kinesis Data Streams(On-Demand)는 NAT Gateway와 같은 이유로 스트림-시간 월 고정 요금이
 * 항상 붙기 때문에, 들어오는 레코드 RPS가 없어도(rps 0) "needs-input"으로 막지 않고 0으로 보고
 * 계속 계산한다. 조회(Outgoing) 트래픽은 이 스트림에서 나가는 선(컨슈머) 개수를 세어 자동 반영한다
 * (SNS의 HTTP 구독자 자동 판단과 같은 설계).
 */
function computeKinesisDataStreamsOutcome(node: FlowNode, edges: FlowEdge[], rpsByNodeId?: ReadonlyMap<string, number>): CostOutcome {
  const rps = rpsByNodeId?.get(node.id) ?? 0;
  const avgRecordSizeKb = node.data.kinesisAvgRecordSizeKb ?? DEFAULT_KINESIS_AVG_RECORD_SIZE_KB;
  const consumerCount = countOutgoingEdges(node.id, edges);
  const result = computeKinesisDataStreamsCost({ rps, avgRecordSizeKb, consumerCount });

  const components: CostComponent[] = [
    { label: "스트림-시간", quantity: 1, unitCostUsd: result.streamHourMonthlyCostUsd, subtotalUsd: result.streamHourMonthlyCostUsd },
    {
      label: "수신(Incoming)",
      quantity: result.monthlyIncomingGb,
      unitCostUsd: result.monthlyIncomingGb > 0 ? result.incomingMonthlyCostUsd / result.monthlyIncomingGb : 0,
      subtotalUsd: result.incomingMonthlyCostUsd,
    },
  ];
  if (result.outgoingMonthlyCostUsd > 0) {
    components.push({
      label: "조회(Outgoing)",
      quantity: result.monthlyOutgoingGb,
      unitCostUsd: result.monthlyOutgoingGb > 0 ? result.outgoingMonthlyCostUsd / result.monthlyOutgoingGb : 0,
      subtotalUsd: result.outgoingMonthlyCostUsd,
    });
  }

  const excludedItemsNote = `레코드 평균 크기 ${avgRecordSizeKb}KB(가정)·컨슈머 ${consumerCount}개(연결된 선 기준 자동 판단) · ${KINESIS_EXCLUDED_ITEMS_NOTE}`;

  return {
    monthlyCostUsd: sumComponents(components),
    components,
    excludedItemsNote,
    ...(rps === 0 ? { isPartial: true, partialNote: "트래픽 연결 없음: 수신 0건, 스트림-시간 요금만 반영" } : {}),
  };
}

const FIREHOSE_EXCLUDED_ITEMS_NOTE = "소스가 Direct PUT이든 Kinesis Data Streams든 같은 요율 적용(요금 계산상 구분 없음)";

/**
 * 13단계: Kinesis Data Firehose는 수신 데이터가 0이어도(rps 0) 고정 요금이 없어 요금 자체가
 * 0원이지만, Kinesis Data Streams와 일관되게 "needs-input"으로 막지 않고 항상 계산한다. 포맷
 * 변환·동적 파티셔닝은 토글이 꺼져 있으면 아예 구성요소에 나타나지 않는다.
 */
function computeFirehoseOutcome(node: FlowNode, rpsByNodeId?: ReadonlyMap<string, number>): CostOutcome {
  const rps = rpsByNodeId?.get(node.id) ?? 0;
  const avgRecordSizeKb = node.data.firehoseAvgRecordSizeKb ?? DEFAULT_FIREHOSE_AVG_RECORD_SIZE_KB;
  const formatConversionEnabled = node.data.firehoseFormatConversionEnabled ?? false;
  const dynamicPartitioningEnabled = node.data.firehoseDynamicPartitioningEnabled ?? false;
  const partitionKeyCount = node.data.firehosePartitionKeyCount ?? DEFAULT_FIREHOSE_PARTITION_KEY_COUNT;
  const bufferSizeMb = node.data.firehoseBufferSizeMb ?? DEFAULT_FIREHOSE_BUFFER_SIZE_MB;
  const jqParserEnabled = node.data.firehoseJqParserEnabled ?? false;
  const result = computeFirehoseCost({
    rps,
    avgRecordSizeKb,
    formatConversionEnabled,
    dynamicPartitioningEnabled,
    partitionKeyCount,
    bufferSizeMb,
    jqParserEnabled,
  });

  const components: CostComponent[] = [
    {
      label: "수집(Ingestion)",
      quantity: result.monthlyIngestedGb,
      unitCostUsd: result.monthlyIngestedGb > 0 ? result.ingestionMonthlyCostUsd / result.monthlyIngestedGb : 0,
      subtotalUsd: result.ingestionMonthlyCostUsd,
    },
  ];
  if (formatConversionEnabled) {
    components.push({
      label: "포맷 변환",
      quantity: result.monthlyIngestedGb,
      unitCostUsd: result.monthlyIngestedGb > 0 ? result.formatConversionMonthlyCostUsd / result.monthlyIngestedGb : 0,
      subtotalUsd: result.formatConversionMonthlyCostUsd,
    });
  }
  if (dynamicPartitioningEnabled) {
    components.push({
      label: "동적 파티셔닝(처리)",
      quantity: result.monthlyIngestedGb,
      unitCostUsd:
        result.monthlyIngestedGb > 0 ? result.dynamicPartitioningProcessingMonthlyCostUsd / result.monthlyIngestedGb : 0,
      subtotalUsd: result.dynamicPartitioningProcessingMonthlyCostUsd,
    });
    components.push({
      label: "동적 파티셔닝(S3 객체)",
      quantity: result.dynamicPartitioningObjectCount,
      unitCostUsd:
        result.dynamicPartitioningObjectCount > 0
          ? result.dynamicPartitioningObjectMonthlyCostUsd / result.dynamicPartitioningObjectCount
          : 0,
      subtotalUsd: result.dynamicPartitioningObjectMonthlyCostUsd,
    });
    if (jqParserEnabled) {
      components.push({
        label: "JQ 파서",
        quantity: 1,
        unitCostUsd: result.jqParserMonthlyCostUsd,
        subtotalUsd: result.jqParserMonthlyCostUsd,
      });
    }
  }

  const excludedItemsNote = `레코드 평균 크기 ${avgRecordSizeKb}KB(가정) · ${FIREHOSE_EXCLUDED_ITEMS_NOTE}`;

  return {
    monthlyCostUsd: sumComponents(components),
    components,
    excludedItemsNote,
    ...(rps === 0 ? { isPartial: true, partialNote: "트래픽 연결 없음: 수집 0건" } : {}),
  };
}

/**
 * 0단계: costFree 라인에 붙일 안내 문구. 6단계: ECS는 이제 WEB_SERVER와 같은 프리셋 기반 비용이
 * 계산돼서(PRESET_SELECTABLE_TYPES 참고) 더 이상 이 함수를 타지 않는다 — Fargate launch type은
 * FARGATE 노드가 별도로 맡고, ECS 컨트롤 플레인 자체도 과금 대상이 아니라서 ECS_SERVICE(논리적
 * 그룹)만 여기 남는다.
 */
function costFreeNoteFor(): string {
  return "AWS가 이 리소스 자체에는 별도 요금을 부과하지 않아요";
}

/**
 * 4단계: 기본 비용이 이미 계산된 라인에만 인터넷 아웃바운드 전송 요금을 추가 구성요소로 얹는다 —
 * 기본 비용조차 못 구한 라인(needs-input 등)에 추가요금만 따로 보여주면 더 헷갈린다. CDN의
 * 프리티어 처리와 같은 방식으로, 이미 있던 partialNote가 있으면 이어붙인다.
 */
function withInternetEgressComponent(
  outcome: CostOutcome,
  node: FlowNode,
  nodes: FlowNode[],
  directToUserNodeIds: ReadonlySet<string>,
  rpsByNodeId?: ReadonlyMap<string, number>,
): { outcome: CostOutcome; applied: boolean } {
  if (!node.type || !INTERNET_EGRESS_ELIGIBLE_TYPES.includes(node.type)) return { outcome, applied: false };
  if (!directToUserNodeIds.has(node.id)) return { outcome, applied: false };
  if (outcome.monthlyCostUsd === undefined) return { outcome, applied: false };

  const rps = rpsByNodeId?.get(node.id) ?? 0;
  const avgResponseSizeKb = nodes.find((candidate) => candidate.type === "USER")?.data.entryAvgResponseSizeKb ?? DEFAULT_ENTRY_AVG_RESPONSE_SIZE_KB;
  const egress = computeInternetEgressCost({ rps, avgResponseSizeKb });

  const egressComponent: CostComponent = {
    label: "인터넷 데이터 전송(아웃바운드)",
    quantity: egress.billableGb,
    unitCostUsd: egress.billableGb > 0 ? egress.monthlyCostUsd / egress.billableGb : 0,
    subtotalUsd: egress.monthlyCostUsd,
  };

  return {
    applied: true,
    outcome: {
      ...outcome,
      monthlyCostUsd: outcome.monthlyCostUsd + egress.monthlyCostUsd,
      components: [...(outcome.components ?? []), egressComponent],
      isPartial: true,
      partialNote: outcome.partialNote ? `${outcome.partialNote} · ${INTERNET_EGRESS_PARTIAL_NOTE}` : INTERNET_EGRESS_PARTIAL_NOTE,
    },
  };
}

/** 캔버스 전체의 비용 탭/헤더 배지가 공통으로 쓰는 집계 — costFree를 뺀 전체 노드를 대상으로 합계와 라인별 상세를 만든다. */
export function summarizeArchitectureCost(
  nodes: FlowNode[],
  presets: ComponentPresetCatalogItem[],
  rpsByNodeId?: ReadonlyMap<string, number>,
  edges?: FlowEdge[],
): ArchitectureCostSummary {
  const presetsByCode = toPresetMap(presets);
  // 4단계: edges가 없으면(기존 호출부/테스트와의 호환) 직접 응답 판정 대상이 없는 것으로 본다.
  const directToUserNodeIds = edges ? computeDirectToUserNodeIds(nodes, edges) : new Set<string>();
  const lines: NodeCostLine[] = [];
  let totalMonthlyCostUsd = 0;
  let resolvedCount = 0;
  let eligibleCount = 0;
  let isLowerBound = false;
  let hasResolvedCdn = false;
  let hasResolvedInternetEgress = false;
  let hasResolvedAlbWithDefaultConn = false;
  let hasResolvedNatWithDefaultPayload = false;
  let hasResolvedLambdaWithDefaults = false;
  let hasResolvedApiGatewayWithDefaultType = false;
  let hasResolvedAppRunnerWithDefaults = false;
  let hasResolvedDynamoDbWithDefaults = false;
  let hasResolvedS3WithDefaults = false;
  let hasResolvedSqsWithDefaults = false;
  let hasResolvedWafWithDefaults = false;
  let hasResolvedKinesisWithDefaults = false;
  let hasResolvedFirehoseWithDefaults = false;

  for (const node of nodes) {
    if (!node.type) continue;

    if (COST_FREE_TYPES.includes(node.type)) {
      lines.push({
        nodeId: node.id,
        label: node.data.label,
        type: node.type,
        costFree: true,
        costFreeNote: costFreeNoteFor(),
      });
      continue;
    }

    eligibleCount += 1;

    if (!COST_RELEVANT_TYPES.includes(node.type)) {
      lines.push({
        nodeId: node.id,
        label: node.data.label,
        type: node.type,
        unresolvedReason: "not-supported",
        unresolvedNote: "이 타입은 아직 비용 계산을 지원하지 않아요",
      });
      isLowerBound = true;
      continue;
    }

    let outcome: CostOutcome;
    let presetDisplayName: string | undefined;

    if (PRESET_SELECTABLE_TYPES.includes(node.type)) {
      if (!node.data.presetCode) {
        outcome = { unresolvedReason: "needs-preset", unresolvedNote: "인스턴스 종류를 고르면 계산돼요" };
      } else {
        const preset = presetsByCode.get(node.data.presetCode);
        presetDisplayName = preset?.displayName;
        if (preset?.monthlyCostUsd !== undefined) {
          // F4: 인스턴스 수를 지정했으면(기본값 1) 프리셋 단가에 그만큼 곱한다.
          const instanceCount = normalizeInstanceCount(node.data.instanceCount);
          const components: CostComponent[] = [
            { label: "인스턴스-시간", quantity: instanceCount, unitCostUsd: preset.monthlyCostUsd, subtotalUsd: preset.monthlyCostUsd * instanceCount },
          ];
          outcome = {
            monthlyCostUsd: sumComponents(components),
            components,
            excludedItemsNote: A1_TYPES.includes(node.type) ? A1_EXCLUDED_ITEMS_NOTE : undefined,
          };
        } else {
          outcome = { unresolvedReason: "needs-input", unresolvedNote: "이 프리셋은 가격 데이터가 아직 없어요" };
        }
      }
    } else if (node.type === "FARGATE") {
      outcome = computeFargateOutcome(node);
    } else if (node.type === "NAT_GATEWAY") {
      outcome = computeNatGatewayOutcome(node, rpsByNodeId);
    } else if (node.type === "LAMBDA") {
      outcome = computeLambdaOutcome(node, rpsByNodeId);
    } else if (node.type === "API_GATEWAY") {
      outcome = computeApiGatewayOutcome(node, rpsByNodeId);
    } else if (node.type === "APP_RUNNER") {
      outcome = computeAppRunnerOutcome(node, rpsByNodeId);
    } else if (node.type === "DYNAMODB") {
      outcome = computeDynamoDbOutcome(node, rpsByNodeId);
    } else if (node.type === "S3") {
      outcome = computeS3Outcome(node, rpsByNodeId);
    } else if (node.type === "SQS") {
      outcome = computeSqsOutcome(node, rpsByNodeId);
    } else if (node.type === "SNS") {
      outcome = computeSnsOutcome(node, nodes, edges ?? [], rpsByNodeId);
    } else if (node.type === "ROUTE53") {
      outcome = computeRoute53Outcome(node, rpsByNodeId);
    } else if (node.type === "WAF") {
      outcome = computeWafOutcome(node, rpsByNodeId);
    } else if (node.type === "GLOBAL_ACCELERATOR") {
      outcome = computeGlobalAcceleratorOutcome();
    } else if (node.type === "KINESIS_DATA_STREAMS") {
      outcome = computeKinesisDataStreamsOutcome(node, edges ?? [], rpsByNodeId);
    } else if (node.type === "KINESIS_DATA_FIREHOSE") {
      outcome = computeFirehoseOutcome(node, rpsByNodeId);
    } else {
      outcome = computeUsageBasedOutcome(node, nodes, rpsByNodeId);
    }

    const egressResult = withInternetEgressComponent(outcome, node, nodes, directToUserNodeIds, rpsByNodeId);
    outcome = egressResult.outcome;
    if (egressResult.applied) hasResolvedInternetEgress = true;

    lines.push({
      nodeId: node.id,
      label: node.data.label,
      type: node.type,
      presetDisplayName,
      ...outcome,
    });

    if (outcome.monthlyCostUsd !== undefined) {
      resolvedCount += 1;
      totalMonthlyCostUsd += outcome.monthlyCostUsd;
      if (outcome.isPartial) isLowerBound = true;
      if (node.type === "CDN") hasResolvedCdn = true;
      if (node.type === "LOAD_BALANCER" && node.data.albRequestsPerConnection === undefined) {
        hasResolvedAlbWithDefaultConn = true;
      }
      if (node.type === "NAT_GATEWAY" && node.data.natAvgPayloadKbPerCall === undefined) {
        hasResolvedNatWithDefaultPayload = true;
      }
      if (
        node.type === "LAMBDA" &&
        (node.data.lambdaMemoryMb === undefined || node.data.lambdaAvgDurationMs === undefined || node.data.lambdaArchitecture === undefined)
      ) {
        hasResolvedLambdaWithDefaults = true;
      }
      if (node.type === "API_GATEWAY" && node.data.apiGatewayType === undefined) {
        hasResolvedApiGatewayWithDefaultType = true;
      }
      if (
        node.type === "APP_RUNNER" &&
        (node.data.appRunnerMaxConcurrency === undefined || node.data.appRunnerMinInstanceCount === undefined)
      ) {
        hasResolvedAppRunnerWithDefaults = true;
      }
      if (
        node.type === "DYNAMODB" &&
        (node.data.dynamoDbItemSizeKb === undefined ||
          node.data.dynamoDbWriteRatioPercent === undefined ||
          node.data.dynamoDbConsistency === undefined)
      ) {
        hasResolvedDynamoDbWithDefaults = true;
      }
      if (node.type === "S3" && (node.data.s3StorageClass === undefined || node.data.s3PutRatioPercent === undefined)) {
        hasResolvedS3WithDefaults = true;
      }
      if (node.type === "SQS" && (node.data.sqsQueueType === undefined || node.data.sqsRequestsPerMessage === undefined)) {
        hasResolvedSqsWithDefaults = true;
      }
      if (node.type === "WAF" && node.data.wafRuleCount === undefined) {
        hasResolvedWafWithDefaults = true;
      }
      if (node.type === "KINESIS_DATA_STREAMS" && node.data.kinesisAvgRecordSizeKb === undefined) {
        hasResolvedKinesisWithDefaults = true;
      }
      if (node.type === "KINESIS_DATA_FIREHOSE" && node.data.firehoseAvgRecordSizeKb === undefined) {
        hasResolvedFirehoseWithDefaults = true;
      }
    } else {
      isLowerBound = true;
    }
  }

  const userNode = nodes.find((node) => node.type === "USER");

  // 2단계 후속: 지금 계산에 실제로 쓰인 가정만 담는다 — CDN/ALB가 없거나 미반영이면 해당 항목은 안 뜬다.
  const costAssumptions: { label: string; note: string }[] = [];
  if (hasResolvedCdn || hasResolvedInternetEgress) {
    // 성우 결정(2026-12-11): 프리티어 반영 사실은 costAssumptions(요약란)가 아니라 해당 줄의
    // isPartial/partialNote로 옮겼다(computeUsageBasedOutcome의 CDN 분기) — 요약란은 지나치기 쉬워서,
    // 그 리소스 비용 줄 바로 아래 + 전체 합계의 "하한값" 배지가 같이 뜨는 쪽이 더 잘 보인다.
    // 4단계: 같은 전역 응답 크기 가정을 인터넷 아웃바운드 전송 요금도 쓰기 때문에 조건에 포함한다.
    if (userNode?.data.entryAvgResponseSizeKb === undefined) {
      costAssumptions.push({
        label: "평균 응답 크기",
        note: `평균 응답 크기 ${DEFAULT_ENTRY_AVG_RESPONSE_SIZE_KB}KB는 기본값(입구 노드에서 직접 지정 안 함)`,
      });
    }
  }
  if (hasResolvedAlbWithDefaultConn) {
    costAssumptions.push({
      label: "ALB",
      note: `연결당 평균 요청 수 ${DEFAULT_ALB_REQUESTS_PER_CONNECTION}건은 기본값(직접 지정 안 함)`,
    });
  }
  if (hasResolvedNatWithDefaultPayload) {
    costAssumptions.push({
      label: "NAT Gateway",
      note: `호출당 평균 처리 바이트(요청+응답 합계) ${DEFAULT_NAT_AVG_PAYLOAD_KB_PER_CALL}KB는 기본값(직접 지정 안 함)`,
    });
  }
  if (hasResolvedLambdaWithDefaults) {
    costAssumptions.push({
      label: "Lambda",
      note: `메모리 ${DEFAULT_LAMBDA_MEMORY_MB}MB(AWS 기본값)·평균 실행 시간 ${DEFAULT_LAMBDA_AVG_DURATION_MS}ms(가정)·아키텍처 ${DEFAULT_LAMBDA_ARCHITECTURE}(가정) 중 직접 지정하지 않은 값이 있어요`,
    });
  }
  if (hasResolvedApiGatewayWithDefaultType) {
    costAssumptions.push({
      label: "API Gateway",
      note: `API 종류 ${DEFAULT_API_GATEWAY_TYPE} API는 기본값(직접 지정 안 함, AWS가 새 API에 권장하는 종류)`,
    });
  }
  if (hasResolvedAppRunnerWithDefaults) {
    costAssumptions.push({
      label: "App Runner",
      note: `동시성 ${DEFAULT_APP_RUNNER_MAX_CONCURRENCY}건/인스턴스·최소 인스턴스 ${DEFAULT_APP_RUNNER_MIN_INSTANCE_COUNT}개 중 직접 지정하지 않은 값이 있어요(AWS 콘솔 기본값)`,
    });
  }
  if (hasResolvedDynamoDbWithDefaults) {
    costAssumptions.push({
      label: "DynamoDB",
      note: `아이템 크기 ${DEFAULT_DYNAMODB_ITEM_SIZE_KB}KB·쓰기 비율 ${DEFAULT_DYNAMODB_WRITE_RATIO_PERCENT}%·일관성 ${DEFAULT_DYNAMODB_CONSISTENCY} 중 직접 지정하지 않은 값이 있어요(가정값)`,
    });
  }
  if (hasResolvedS3WithDefaults) {
    costAssumptions.push({
      label: "S3",
      note: `스토리지 클래스 ${DEFAULT_S3_STORAGE_CLASS}·PUT/COPY/POST/LIST 비율 ${DEFAULT_S3_PUT_RATIO_PERCENT}% 중 직접 지정하지 않은 값이 있어요(가정값)`,
    });
  }
  if (hasResolvedSqsWithDefaults) {
    costAssumptions.push({
      label: "SQS",
      note: `큐 종류 ${DEFAULT_SQS_QUEUE_TYPE}·메시지당 요청 수 ${DEFAULT_SQS_REQUESTS_PER_MESSAGE}건 중 직접 지정하지 않은 값이 있어요(가정값)`,
    });
  }
  if (hasResolvedWafWithDefaults) {
    costAssumptions.push({
      label: "WAF",
      note: `규칙 수 ${DEFAULT_WAF_RULE_COUNT}개는 기본값(직접 지정 안 함)`,
    });
  }
  if (hasResolvedKinesisWithDefaults) {
    costAssumptions.push({
      label: "Kinesis Data Streams",
      note: `레코드 평균 크기 ${DEFAULT_KINESIS_AVG_RECORD_SIZE_KB}KB는 기본값(직접 지정 안 함, 가정값)`,
    });
  }
  if (hasResolvedFirehoseWithDefaults) {
    costAssumptions.push({
      label: "Kinesis Data Firehose",
      note: `레코드 평균 크기 ${DEFAULT_FIREHOSE_AVG_RECORD_SIZE_KB}KB는 기본값(직접 지정 안 함, 가정값)`,
    });
  }

  // 비용 탭 하단의 "가격 기준일" 각주용 — 프리셋들은 한 번에 같이 수집돼서 보통 전부 같은 날짜/리전이다.
  const pricingSample = presets.find((preset) => preset.pricingFetchedAt !== undefined);

  return {
    lines,
    totalMonthlyCostUsd: Math.round(totalMonthlyCostUsd * 100) / 100,
    isLowerBound,
    resolvedCount,
    eligibleCount,
    pricingFetchedAt: pricingSample?.pricingFetchedAt,
    pricingRegion: pricingSample?.awsRegion,
    assumptionUserNodeId: userNode?.id,
    assumptionAvgRps: userNode?.data.entryAvgRps,
    assumptionAvgResponseSizeKb: userNode?.data.entryAvgResponseSizeKb ?? DEFAULT_ENTRY_AVG_RESPONSE_SIZE_KB,
    assumptionAvgResponseSizeIsDefault: userNode?.data.entryAvgResponseSizeKb === undefined,
    costAssumptions,
  };
}
