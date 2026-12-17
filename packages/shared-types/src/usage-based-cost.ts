/**
 * F4: CDN(CloudFront)과 LOAD_BALANCER(ALB)는 EC2/RDS/ElastiCache와 달리 "인스턴스 하나당 고정 요금"이
 * 아니라 트래픽 사용량에 따라 과금되는 서비스라, component_presets 카탈로그(AWS Price List Bulk API)로는
 * 가격을 받아올 수 없다. 대신 AWS 공식 가격 페이지(2026-11 기준, 아래 출처)에서 직접 확인한 단가를
 * 이 파일에 상수로 박아두고, 트래픽 전파 엔진이 계산한 RPS를 입력 삼아 월 비용을 계산한다.
 *
 * 출처:
 * - ALB: https://aws.amazon.com/elasticloadbalancing/pricing/ (us-east-1 예시 기준 $0.0225/ALB-시간, $0.008/LCU-시간)
 * - CloudFront: https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/
 *   ("Hong Kong, Indonesia, Philippines, Singapore, South Korea, Taiwan, Thailand, Malaysia, and Vietnam" 열 — 대한민국 포함)
 */

/**
 * 성우 결정(2026-12-11): "한 달"의 길이를 Fargate/NAT Gateway의 시간당 요금 계산과 같은 기준(AWS가
 * 공식적으로 쓰는 월평균 730시간 = 365일/12개월)으로 통일한다. CDN 월 요청 수/전송량, NAT 월 처리량,
 * "전체 트래픽" 패널 계산이 전부 이 상수를 함께 쓴다.
 */
export const SECONDS_PER_MONTH = 730 * 60 * 60;
/** 이 파일의 GB 계산은 모두 10진 단위(1GB = 1,000,000KB)를 쓴다 — AWS 가격표 예시 계산과 같은 방식. */
export const KB_PER_GB = 1_000_000;

/**
 * F7(A4): USER(입구) 노드의 "평균 응답 크기"를 비워두면 CDN 월 전송량·로드밸런서 처리 데이터
 * 차원이 전부 계산되지 않던 문제 — 성우가 준 시안(H2)에 그대로 명시된 예시값(2.6KB)을 기본값으로
 * 쓴다. 입력창에는 "기본값" 칩과 함께 이 값이 미리 채워져 보인다.
 */
export const DEFAULT_ENTRY_AVG_RESPONSE_SIZE_KB = 2.6;

// ── ALB(Application Load Balancer) ──────────────────────────────────────────

const ALB_HOURLY_USD = 0.0225;
const ALB_LCU_HOURLY_USD = 0.008;
/** LCU 1개 = 신규 연결 초당 25개(AWS 공식 정의). */
const ALB_NEW_CONNECTIONS_PER_LCU = 25;
/** F5: "고정 요금만 반영" — LCU를 전혀 계산 못 해도, ALB가 떠 있는 한 항상 붙는 시간당 요금만이라도. */
export const ALB_FIXED_MONTHLY_USD = Math.round(ALB_HOURLY_USD * 730 * 100) / 100;
/**
 * F7(A4): "연결당 평균 요청 수"를 비워두면 LCU를 전혀 계산할 수 없던 문제 — 커넥션 재사용 시 요청
 * 수는 웹 서버 소프트웨어 설정에 따라 10배까지 갈리는데(Apache 기본값 100, Nginx 기본값 1000),
 * 성우와 상의해 Nginx 기본값(1000) 기준으로 뒀다(2026-11 결정). 실제 값은 언제든 직접 바꿀 수 있다.
 */
export const DEFAULT_ALB_REQUESTS_PER_CONNECTION = 1000;

export interface AlbCostInput {
  /** 이 로드밸런서에 도착하는 RPS(트래픽 전파 엔진 계산값). */
  rps: number;
  /** 연결을 재사용(keep-alive)하는지. false면 요청마다 새 연결을 맺는다고 본다. */
  connectionReuse: boolean;
  /** connectionReuse가 true일 때만 의미 있음 — 연결 하나당 평균 요청 수. */
  requestsPerConnection?: number;
  /** F5: 연결당 평균 요청 수가 없어 LCU를 못 구해도, ALB 고정 요금만이라도 반영할지. */
  acceptPartialCost?: boolean;
}

export interface AlbCostResult {
  newConnectionsPerSec: number;
  lcuFromNewConnections: number;
  monthlyCostUsd: number;
  /** true면 LCU 없이 고정 요금만 반영된 값 — 합계를 "하한값"으로 표시해야 한다. */
  isPartial: boolean;
}

/**
 * LCU는 "신규 연결/활성 연결/처리 데이터/규칙 평가" 4가지 차원 중 가장 큰 값으로 매겨지는데, 활성
 * 연결·처리 데이터·규칙 평가 차원은 연결 유지시간 등 검증되지 않은 가정이 필요해서 반영하지 않는다
 * (성우와 상의해 범위를 좁힌 부분 — 2026-11 결정). 신규 연결 차원만으로 계산하므로, 실제 청구액은
 * 이 값보다 클 수 있다는 걸 항상 같이 보여줘야 한다.
 */
export function computeAlbCost(input: AlbCostInput): AlbCostResult | null {
  const newConnectionsPerSec = input.connectionReuse
    ? input.requestsPerConnection && input.requestsPerConnection > 0
      ? input.rps / input.requestsPerConnection
      : null
    : input.rps;

  if (newConnectionsPerSec === null) {
    if (!input.acceptPartialCost) return null;
    return { newConnectionsPerSec: 0, lcuFromNewConnections: 0, monthlyCostUsd: ALB_FIXED_MONTHLY_USD, isPartial: true };
  }

  const lcuFromNewConnections = newConnectionsPerSec / ALB_NEW_CONNECTIONS_PER_LCU;
  const monthlyCostUsd = (ALB_HOURLY_USD + lcuFromNewConnections * ALB_LCU_HOURLY_USD) * 730;
  return { newConnectionsPerSec, lcuFromNewConnections, monthlyCostUsd: Math.round(monthlyCostUsd * 100) / 100, isPartial: false };
}

// ── CDN(CloudFront) ──────────────────────────────────────────────────────────

/** 대한민국이 포함된 열 기준 — 데이터 전송(GB당 USD) 누진 구간. */
const CLOUDFRONT_KR_TRANSFER_TIERS: { upToGb: number; usdPerGb: number }[] = [
  { upToGb: 1_000, usdPerGb: 0 },
  { upToGb: 10_000, usdPerGb: 0.12 },
  { upToGb: 50_000, usdPerGb: 0.1 },
  { upToGb: 150_000, usdPerGb: 0.095 },
  { upToGb: 500_000, usdPerGb: 0.09 },
  { upToGb: 1_024_000, usdPerGb: 0.08 },
  { upToGb: 5_024_000, usdPerGb: 0.07 },
  { upToGb: Infinity, usdPerGb: 0.06 },
];
const CLOUDFRONT_KR_FREE_REQUESTS_PER_MONTH = 10_000_000;
const CLOUDFRONT_KR_HTTPS_USD_PER_10K_REQUESTS = 0.012;

function computeTieredTransferCostUsd(totalGb: number): number {
  let remaining = totalGb;
  let previousThreshold = 0;
  let cost = 0;
  for (const tier of CLOUDFRONT_KR_TRANSFER_TIERS) {
    const tierSizeGb = tier.upToGb - previousThreshold;
    const gbInTier = Math.min(remaining, tierSizeGb);
    cost += gbInTier * tier.usdPerGb;
    remaining -= gbInTier;
    previousThreshold = tier.upToGb;
    if (remaining <= 0) break;
  }
  return cost;
}

export interface CdnCostInput {
  /** 이 CDN에 도착하는(= 뷰어가 보낸) RPS — 캐시 적중 여부와 무관하게 전부 응답을 내려준다. */
  rps: number;
  /** 평균 응답 크기(KB) — USER 입구 노드의 전역 가정을 그대로 쓰거나, 필요하면 재정의한다. */
  avgResponseSizeKb: number;
}

export interface CdnCostResult {
  monthlyRequests: number;
  monthlyTransferGb: number;
  requestCostUsd: number;
  transferCostUsd: number;
  monthlyCostUsd: number;
}

/**
 * 캐시 적중률은 이 비용에 영향을 주지 않는다 — CloudFront는 캐시가 맞든 틀리든 뷰어에게 응답을
 * 내려주고 그만큼 과금되기 때문이다(적중률은 대신 origin으로 가는 트래픽을 줄여서 뒷단 비용에
 * 영향을 준다 — traffic-rps.ts의 CDN pass-through 처리 참고).
 */
export function computeCdnCost(input: CdnCostInput): CdnCostResult {
  const monthlyRequests = input.rps * SECONDS_PER_MONTH;
  const monthlyTransferGb = (input.rps * input.avgResponseSizeKb * SECONDS_PER_MONTH) / KB_PER_GB;

  const billableRequests = Math.max(0, monthlyRequests - CLOUDFRONT_KR_FREE_REQUESTS_PER_MONTH);
  const requestCostUsd = (billableRequests / 10_000) * CLOUDFRONT_KR_HTTPS_USD_PER_10K_REQUESTS;
  const transferCostUsd = computeTieredTransferCostUsd(monthlyTransferGb);

  return {
    monthlyRequests,
    monthlyTransferGb,
    requestCostUsd: Math.round(requestCostUsd * 100) / 100,
    transferCostUsd: Math.round(transferCostUsd * 100) / 100,
    monthlyCostUsd: Math.round((requestCostUsd + transferCostUsd) * 100) / 100,
  };
}

// ── 인터넷 데이터 전송(아웃바운드, Data Transfer Out to Internet) ─────────────────

/**
 * 4단계: CDN 없이 ALB/EC2 등이 사용자에게 직접 응답하는 경로의 인터넷 아웃바운드 전송 요금.
 * AWS Price List Bulk API에서 직접 확인(2026-12-15, servicecode "AWSDataTransfer", 리전
 * us-east-1, SKU "HQEH3ZWJVT46JHRG", usagetype "DataTransfer-Out-Bytes", transferType
 * "AWS Outbound", 발행일 2026-12-10, effectiveDate 2026-12-01). 출처:
 * https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSDataTransfer/current/us-east-1/index.json
 *
 * 프리티어(월 100GB)는 이 SKU의 누진 구간표에는 없고, AWS EC2 가격 페이지(https://aws.amazon.com/ec2/pricing/on-demand/)의
 * "Data Transfer" 항목에 "매달 100GB까지 인터넷 아웃바운드 전송 무료"라고 별도로 안내돼 있다 —
 * EC2/RDS/S3 등 계정 전체의 인터넷 아웃바운드를 합산해서 공유하는 전역 풀이라, CDN의 전송 무료
 * 제공량(서비스 전용 1TB)과는 완전히 다른 풀이다. 그래서 CDN 프리티어와 같은 isPartial 하한값
 * 처리를 한다(계정이 이 풀을 이미 다른 용도로 썼을 수 있다는 불확실성이 남는다).
 */
export const INTERNET_EGRESS_FREE_GB_PER_MONTH = 100;
const INTERNET_EGRESS_TRANSFER_TIERS: { upToGb: number; usdPerGb: number }[] = [
  { upToGb: 10_240, usdPerGb: 0.09 },
  { upToGb: 51_200, usdPerGb: 0.085 },
  { upToGb: 153_600, usdPerGb: 0.07 },
  { upToGb: Infinity, usdPerGb: 0.05 },
];

function computeTieredInternetEgressCostUsd(billableGb: number): number {
  let remaining = billableGb;
  let previousThreshold = 0;
  let cost = 0;
  for (const tier of INTERNET_EGRESS_TRANSFER_TIERS) {
    const tierSizeGb = tier.upToGb - previousThreshold;
    const gbInTier = Math.min(remaining, tierSizeGb);
    cost += gbInTier * tier.usdPerGb;
    remaining -= gbInTier;
    previousThreshold = tier.upToGb;
    if (remaining <= 0) break;
  }
  return cost;
}

export interface InternetEgressCostInput {
  /** 이 노드가 사용자에게 직접 응답하며 내보내는 RPS. */
  rps: number;
  /** 평균 응답 크기(KB) — CDN/ALB와 같은 USER 입구 노드의 전역 가정을 그대로 쓴다. */
  avgResponseSizeKb: number;
}

export interface InternetEgressCostResult {
  monthlyTransferGb: number;
  /** 월 100GB 무료 제공량을 뺀, 실제로 과금되는 GB. */
  billableGb: number;
  monthlyCostUsd: number;
}

export function computeInternetEgressCost(input: InternetEgressCostInput): InternetEgressCostResult {
  const monthlyTransferGb = (input.rps * input.avgResponseSizeKb * SECONDS_PER_MONTH) / KB_PER_GB;
  const billableGb = Math.max(0, monthlyTransferGb - INTERNET_EGRESS_FREE_GB_PER_MONTH);
  const monthlyCostUsd = computeTieredInternetEgressCostUsd(billableGb);
  return { monthlyTransferGb, billableGb, monthlyCostUsd: Math.round(monthlyCostUsd * 100) / 100 };
}

// ── Fargate (AWS Fargate — ECS/EKS 서버리스 컴퓨트) ────────────────────────────

/**
 * 2단계: Fargate는 프리셋 카탈로그(인스턴스 타입)가 아니라 vCPU/메모리를 각자 고르는 방식이라
 * usage-based-cost.ts에 둔다. 가격은 AWS Price List Bulk API에서 직접 확인(2026-12-08,
 * us-east-1, Linux/X86_64, 리전 "US East (N. Virginia)", servicecode "AmazonECS",
 * usagetype "USE1-Fargate-vCPU-Hours:perCPU"/"USE1-Fargate-GB-Hours"). 출처:
 * https://aws.amazon.com/fargate/pricing/
 */
export const FARGATE_VCPU_HOURLY_USD = 0.0404800000;
export const FARGATE_GB_HOURLY_USD = 0.0044450000;
const FARGATE_HOURS_PER_MONTH = 730;

/**
 * AWS 공식 문서의 Fargate 태스크 크기 표(Linux/X86_64 기준) — vCPU별로 고를 수 있는 메모리 범위.
 * 출처: https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task-cpu-memory-error.html
 */
export const FARGATE_VALID_COMBOS: { vcpu: number; minMemoryGb: number; maxMemoryGb: number; memoryStepGb: number }[] = [
  { vcpu: 0.25, minMemoryGb: 0.5, maxMemoryGb: 2, memoryStepGb: 1 },
  { vcpu: 0.5, minMemoryGb: 1, maxMemoryGb: 4, memoryStepGb: 1 },
  { vcpu: 1, minMemoryGb: 2, maxMemoryGb: 8, memoryStepGb: 1 },
  { vcpu: 2, minMemoryGb: 4, maxMemoryGb: 16, memoryStepGb: 1 },
  { vcpu: 4, minMemoryGb: 8, maxMemoryGb: 30, memoryStepGb: 1 },
  { vcpu: 8, minMemoryGb: 16, maxMemoryGb: 60, memoryStepGb: 4 },
  { vcpu: 16, minMemoryGb: 32, maxMemoryGb: 120, memoryStepGb: 8 },
];

export const FARGATE_VALID_VCPU_OPTIONS: number[] = FARGATE_VALID_COMBOS.map((combo) => combo.vcpu);

/** 고른 vCPU에서 고를 수 있는 메모리(GB) 목록 — 인스펙터의 메모리 드롭다운이 이 목록만 보여준다. */
export function getFargateMemoryOptionsGb(vcpu: number): number[] {
  const combo = FARGATE_VALID_COMBOS.find((candidate) => candidate.vcpu === vcpu);
  if (!combo) return [];
  const options: number[] = [];
  for (let memoryGb = combo.minMemoryGb; memoryGb <= combo.maxMemoryGb; memoryGb += combo.memoryStepGb) {
    options.push(Math.round(memoryGb * 100) / 100);
  }
  return options;
}

export function isValidFargateCombo(vcpu: number, memoryGb: number): boolean {
  return getFargateMemoryOptionsGb(vcpu).includes(memoryGb);
}

// ── NAT Gateway ──────────────────────────────────────────────────────────────

/**
 * 3단계: NAT Gateway는 "시간당 고정 요금 + GB당 데이터 처리 요금" 구조라 Fargate와 같은 패턴으로
 * usage-based-cost.ts에 둔다. 가격은 AWS Price List Bulk API에서 직접 확인(2026-12-08, us-east-1,
 * 리전 "US East (N. Virginia)", servicecode "AmazonEC2", SKU "M2YSHUBETB3JX4M4"(시간당,
 * usagetype "NatGateway-Hours") / "59S5R83GFPUAGVR5"(GB당, usagetype "NatGateway-Bytes")).
 * 출처: https://aws.amazon.com/vpc/pricing/
 */
export const NAT_GATEWAY_HOURLY_USD = 0.045;
export const NAT_GATEWAY_PER_GB_USD = 0.045;
const NAT_GATEWAY_HOURS_PER_MONTH = 730;

/**
 * 성우 피드백(2026-12-09): NAT를 지나는 바이트는 사용자에게 나가는 응답이 아니라 프라이빗
 * 서브넷의 서버가 밖으로 거는 호출이라, CDN의 entryAvgResponseSizeKb(사용자 응답 크기 가정)를
 * 재사용하면 안 된다 — NAT 전용 "호출당 평균 처리 바이트(요청+응답 합계)" 가정을 따로 둔다.
 * 5KB는 가벼운 REST/JSON API 호출 하나의 요청+응답 합계 기준으로 잡은 값이고, AWS 공식 가격처럼
 * 출처가 있는 숫자가 아니라 판단값이다(기존 읽기:쓰기 90:10 기본값과 같은 성격 — traffic-rps.ts
 * 참고). 캔버스에서 노드마다 직접 바꿀 수 있고, "가정" 칩으로 표시한다.
 */
export const DEFAULT_NAT_AVG_PAYLOAD_KB_PER_CALL = 5;

export interface NatGatewayCostInput {
  /** 이 NAT Gateway 노드로 들어오는(= 노드.in, 엣지 기준) RPS. 들어오는 선이 없으면 0. */
  rps: number;
  /** 호출 1건(요청+응답 합계)의 평균 처리 바이트(KB). */
  avgPayloadKbPerCall: number;
}

export interface NatGatewayCostResult {
  monthlyProcessedGb: number;
  hourlyMonthlyCostUsd: number;
  dataProcessingMonthlyCostUsd: number;
  monthlyCostUsd: number;
}

/**
 * 시간당 요금은 NAT Gateway가 떠 있는 한 트래픽과 무관하게 항상 붙는다 — rps가 0이어도
 * 시간당 요금만큼은 반영된다(호출하는 쪽이 "트래픽 연결 없음" 안내를 같이 보여줘야 한다).
 */
export function computeNatGatewayCost(input: NatGatewayCostInput): NatGatewayCostResult {
  const monthlyProcessedGb = (input.rps * input.avgPayloadKbPerCall * SECONDS_PER_MONTH) / KB_PER_GB;
  const hourlyMonthlyCostUsd = NAT_GATEWAY_HOURLY_USD * NAT_GATEWAY_HOURS_PER_MONTH;
  const dataProcessingMonthlyCostUsd = monthlyProcessedGb * NAT_GATEWAY_PER_GB_USD;
  return {
    monthlyProcessedGb: Math.round(monthlyProcessedGb * 100) / 100,
    hourlyMonthlyCostUsd: Math.round(hourlyMonthlyCostUsd * 100) / 100,
    dataProcessingMonthlyCostUsd: Math.round(dataProcessingMonthlyCostUsd * 100) / 100,
    monthlyCostUsd: Math.round((hourlyMonthlyCostUsd + dataProcessingMonthlyCostUsd) * 100) / 100,
  };
}

/**
 * 4단계: 퍼블릭 IPv4 — AWS Price List Bulk API에서 직접 확인(2026-12-15, us-east-1,
 * servicecode "AmazonVPC", SKU "4GQUNXTFWVSGPUZK", usagetype "USE1-PublicIPv4:InUseAddress",
 * "Hourly charge for In-use Public IPv4 Addresses"). AWS 공식 가격 페이지(https://aws.amazon.com/vpc/pricing/)로
 * 교차 확인: 무료 제공량이 전혀 없고(첫 번째 IP부터 과금), in-use·idle 요금이 같다. ECS(Fargate
 * 포함)가 "VPC 안에 퍼블릭 IPv4를 만드는 서비스" 목록에 명시돼 있다.
 */
export const FARGATE_PUBLIC_IPV4_HOURLY_USD = 0.005;

/**
 * 4단계: 임시 스토리지(ephemeral storage) — AWS Price List Bulk API에서 직접 확인(2026-12-15,
 * us-east-1, servicecode "AmazonECS", SKU "7KPDPTDSCT4J3Z64", usagetype
 * "USE1-Fargate-EphemeralStorage-GB-Hours"). AWS 공식 Fargate 가격 페이지의 초당 단가
 * ($0.0000000308/GB/초 × 3600초 ≈ $0.00011088)와 교차 확인(반올림 차이 0.1% 수준). 기본
 * 20GB까지 무료, 최대 200GB까지 설정 가능(출처: AWS ECS 개발자 가이드 "fargate-task-storage").
 * 출처: https://aws.amazon.com/fargate/pricing/ , https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-task-storage.html
 */
export const FARGATE_EPHEMERAL_STORAGE_GB_HOURLY_USD = 0.000111;
export const FARGATE_EPHEMERAL_STORAGE_FREE_GB = 20;
export const FARGATE_EPHEMERAL_STORAGE_MAX_GB = 200;

export interface FargateCostInput {
  vcpu: number;
  memoryGb: number;
  /** 이 설정으로 동시에 떠 있는 태스크 수. 기본값 1. */
  taskCount: number;
  /** 4단계: 이 태스크에 퍼블릭 IPv4를 붙였는지. 퍼블릭/프라이빗 서브넷 중 어디 쓰는지 추측할 수 없어서 명시적으로 받는다 — 기본값 false(미사용, 요금 없음). */
  hasPublicIp?: boolean;
  /** 4단계: 태스크당 임시 스토리지(GB, 20~200) — 비워두면 AWS 기본값(20GB, 무료)으로 계산한다. */
  ephemeralStorageGb?: number;
}

export interface FargateCostResult {
  vcpuMonthlyCostUsd: number;
  memoryMonthlyCostUsd: number;
  publicIpMonthlyCostUsd: number;
  ephemeralStorageMonthlyCostUsd: number;
  monthlyCostUsd: number;
}

export function computeFargateCost(input: FargateCostInput): FargateCostResult {
  const vcpuMonthlyCostUsd = input.vcpu * FARGATE_VCPU_HOURLY_USD * FARGATE_HOURS_PER_MONTH * input.taskCount;
  const memoryMonthlyCostUsd = input.memoryGb * FARGATE_GB_HOURLY_USD * FARGATE_HOURS_PER_MONTH * input.taskCount;
  const publicIpMonthlyCostUsd = input.hasPublicIp
    ? FARGATE_PUBLIC_IPV4_HOURLY_USD * FARGATE_HOURS_PER_MONTH * input.taskCount
    : 0;
  const ephemeralStorageGb = input.ephemeralStorageGb ?? FARGATE_EPHEMERAL_STORAGE_FREE_GB;
  const billableEphemeralStorageGb = Math.max(0, ephemeralStorageGb - FARGATE_EPHEMERAL_STORAGE_FREE_GB);
  const ephemeralStorageMonthlyCostUsd =
    billableEphemeralStorageGb * FARGATE_EPHEMERAL_STORAGE_GB_HOURLY_USD * FARGATE_HOURS_PER_MONTH * input.taskCount;

  return {
    vcpuMonthlyCostUsd: Math.round(vcpuMonthlyCostUsd * 100) / 100,
    memoryMonthlyCostUsd: Math.round(memoryMonthlyCostUsd * 100) / 100,
    publicIpMonthlyCostUsd: Math.round(publicIpMonthlyCostUsd * 100) / 100,
    ephemeralStorageMonthlyCostUsd: Math.round(ephemeralStorageMonthlyCostUsd * 100) / 100,
    monthlyCostUsd:
      Math.round((vcpuMonthlyCostUsd + memoryMonthlyCostUsd + publicIpMonthlyCostUsd + ephemeralStorageMonthlyCostUsd) * 100) / 100,
  };
}

// ── Lambda ─────────────────────────────────────────────────────────────────

/**
 * 3단계: Lambda는 "요청 요금 + 실행 시간(GB-초) 요금" 구조다. 가격은 AWS Price List Bulk API에서
 * 직접 확인(2026-12-10, us-east-1, 리전 "US East (Northern Virginia)", servicecode "AWSLambda",
 * SKU "GU2ZS9HVP6QTQ7KE"(요청, usagetype "Request") / "TG3M4CAGBA3NYQBH"(실행시간 x86_64,
 * usagetype "Lambda-GB-Second") / "72SBSFWPMDTH8S3J"(실행시간 arm64, usagetype
 * "Lambda-GB-Second-ARM")). 실행 시간 요금은 누진 구간(Tier)이 있지만 x86 기준 월 60억 GB-초,
 * arm64 기준 월 75억 GB-초까지 이 단가가 그대로 적용돼서 학습 규모에서는 영향이 없다.
 * 출처: https://aws.amazon.com/lambda/pricing/
 *
 * 무료 제공량(월 100만 요청 + 40만 GB-초, 상시)은 CDN과 같은 이유로 반영한다(성우 결정,
 * 2026-12-11) — 계정을 여러 서비스가 공유하는 엔터프라이즈가 아니라, 계정 하나를 이 설계에만
 * 쓰는 개인/학습 용도를 가정하기 때문이다. 다만 그 계정이 이 다이어그램 밖에서 이미 무료
 * 제공량을 썼을 수 있다는 걸 호출하는 쪽(node-cost.ts)이 isPartial/partialNote로 알려야 한다.
 */
export const LAMBDA_REQUEST_USD = 0.0000002;
export const LAMBDA_GB_SECOND_X86_USD = 0.0000166667;
export const LAMBDA_GB_SECOND_ARM_USD = 0.0000133334;
export const LAMBDA_FREE_REQUESTS_PER_MONTH = 1_000_000;
export const LAMBDA_FREE_GB_SECONDS_PER_MONTH = 400_000;

/**
 * 4단계(Lambda 고급 기능): 2026-12-15 AWS Price List Bulk API(AWSLambda, us-east-1)로 확인, 같은 날
 * https://aws.amazon.com/lambda/pricing/ 페이지 텍스트와 교차 검증 완료.
 * - Provisioned Concurrency "대기 중" 요금(프로비전해둔 동안 호출 여부와 무관하게 과금, SKU
 *   BMKCD2ZCEYKTYYCB/MV7PTBS82AVCMXJJ): $0.0000041667/GB-s(x86), $0.0000033334/GB-s(arm64).
 * - AWS 공식 페이지: "The Lambda free tier does not apply to functions enabling Provisioned
 *   Concurrency." — Provisioned Concurrency를 켜면 그 함수는 상시 무료 제공량 대상에서 제외된다.
 * - 프로비전 구간 중 실제 호출된 실행 시간은 평소보다 싼 할인 단가(SKU ZZF88MXYPS4DGSEZ,
 *   $0.0000097222/GB-s)가 적용되지만, 이 계산기는 그 구간별 분리(얼마나 프로비전 용량 안에서
 *   처리됐는지)를 모델링하지 않고 평소 온디맨드 단가(LAMBDA_GB_SECOND_X86_USD 등)를 그대로 써서
 *   보수적으로(실제보다 약간 높게) 계산한다 — 이렇게 해야 이 프로젝트의 하한값 원칙(실제보다
 *   적게 보여주지 않기)에 안전하다.
 */
export const LAMBDA_PROVISIONED_CONCURRENCY_GB_SECOND_X86_USD = 0.0000041667;
export const LAMBDA_PROVISIONED_CONCURRENCY_GB_SECOND_ARM_USD = 0.0000033334;

/**
 * 4단계(Lambda 고급 기능): 2026-12-15 AWS Price List Bulk API(AWSLambda, SKU CVY5JH8RFRXMP92N/
 * CH6HMM86MH4K8KCS)로 확인 — 아키텍처와 무관하게 동일 단가. 공식 페이지("Lambda Ephemeral
 * Storage Pricing")와 교차 검증 완료: 함수당 512MB까지 무료, 512~10,240MB(1MB 단위)로 추가
 * 설정 가능, 초과분은 GB-초당 $0.0000000309.
 */
export const LAMBDA_EPHEMERAL_STORAGE_GB_SECOND_USD = 0.0000000309;
export const LAMBDA_FREE_EPHEMERAL_STORAGE_MB = 512;
export const LAMBDA_MIN_EPHEMERAL_STORAGE_MB = 512;
export const LAMBDA_MAX_EPHEMERAL_STORAGE_MB = 10_240;

export const LAMBDA_MIN_MEMORY_MB = 128;
export const LAMBDA_MAX_MEMORY_MB = 10_240;
/** AWS Lambda 콘솔이 함수를 새로 만들 때 기본으로 채워주는 값 — 가정이 아니라 AWS 기본값. */
export const DEFAULT_LAMBDA_MEMORY_MB = 128;
/** 가정값(출처 없는 판단값) — 가벼운 REST/JSON API 핸들러 기준. NAT의 호출당 평균 바이트와 같은 성격. */
export const DEFAULT_LAMBDA_AVG_DURATION_MS = 200;
export type LambdaArchitecture = "x86_64" | "arm64";
/** 가정값 — AWS Lambda 함수를 새로 만들 때 기본으로 선택되는 아키텍처. */
export const DEFAULT_LAMBDA_ARCHITECTURE: LambdaArchitecture = "x86_64";

/** 메모리(MB)를 AWS가 허용하는 범위(128~10,240MB)의 정수로 보정한다. */
export function normalizeLambdaMemoryMb(memoryMb: number): number {
  const clamped = Math.min(LAMBDA_MAX_MEMORY_MB, Math.max(LAMBDA_MIN_MEMORY_MB, memoryMb));
  return Math.round(clamped);
}

export interface LambdaCostInput {
  /** 이 Lambda 노드로 들어오는(= node.in, 엣지 기준) RPS. 들어오는 선이 없으면 0. */
  rps: number;
  memoryMb: number;
  avgDurationMs: number;
  architecture: LambdaArchitecture;
  /** 4단계: 프로비전해둘 동시성(인스턴스) 수. 0이거나 비우면 미사용(기존 온디맨드 방식 그대로). */
  provisionedConcurrency?: number;
  /** 4단계: 함수당 임시 스토리지(MB, 512~10,240). 비워두면 AWS 기본값(512MB, 무료). */
  ephemeralStorageMb?: number;
}

export interface LambdaCostResult {
  monthlyInvocations: number;
  monthlyGbSeconds: number;
  requestCostUsd: number;
  durationCostUsd: number;
  provisionedConcurrencyCostUsd: number;
  ephemeralStorageCostUsd: number;
  /** true면 Provisioned Concurrency 사용 중이라 AWS 정책상 상시 무료 제공량이 이 함수에 적용되지 않았다는 뜻. */
  freeTierSkippedForProvisionedConcurrency: boolean;
  monthlyCostUsd: number;
}

export function computeLambdaCost(input: LambdaCostInput): LambdaCostResult {
  const memoryMb = normalizeLambdaMemoryMb(input.memoryMb);
  const monthlyInvocations = input.rps * SECONDS_PER_MONTH;
  const monthlySeconds = monthlyInvocations * (input.avgDurationMs / 1000);
  const monthlyGbSeconds = monthlySeconds * (memoryMb / 1024);

  const hasProvisionedConcurrency = (input.provisionedConcurrency ?? 0) > 0;
  const billableRequests = hasProvisionedConcurrency ? monthlyInvocations : Math.max(0, monthlyInvocations - LAMBDA_FREE_REQUESTS_PER_MONTH);
  const billableGbSeconds = hasProvisionedConcurrency ? monthlyGbSeconds : Math.max(0, monthlyGbSeconds - LAMBDA_FREE_GB_SECONDS_PER_MONTH);
  const gbSecondRate = input.architecture === "arm64" ? LAMBDA_GB_SECOND_ARM_USD : LAMBDA_GB_SECOND_X86_USD;

  const requestCostUsd = billableRequests * LAMBDA_REQUEST_USD;
  const durationCostUsd = billableGbSeconds * gbSecondRate;

  const provisionedConcurrencyRate =
    input.architecture === "arm64" ? LAMBDA_PROVISIONED_CONCURRENCY_GB_SECOND_ARM_USD : LAMBDA_PROVISIONED_CONCURRENCY_GB_SECOND_X86_USD;
  const provisionedConcurrencyCostUsd = hasProvisionedConcurrency
    ? (input.provisionedConcurrency ?? 0) * (memoryMb / 1024) * provisionedConcurrencyRate * SECONDS_PER_MONTH
    : 0;

  const ephemeralStorageMb = input.ephemeralStorageMb ?? LAMBDA_FREE_EPHEMERAL_STORAGE_MB;
  const billableEphemeralStorageGb = Math.max(0, (ephemeralStorageMb - LAMBDA_FREE_EPHEMERAL_STORAGE_MB) / 1024);
  const ephemeralStorageCostUsd = billableEphemeralStorageGb * monthlySeconds * LAMBDA_EPHEMERAL_STORAGE_GB_SECOND_USD;

  return {
    monthlyInvocations: Math.round(monthlyInvocations * 100) / 100,
    monthlyGbSeconds: Math.round(monthlyGbSeconds * 100) / 100,
    requestCostUsd: Math.round(requestCostUsd * 100) / 100,
    durationCostUsd: Math.round(durationCostUsd * 100) / 100,
    provisionedConcurrencyCostUsd: Math.round(provisionedConcurrencyCostUsd * 100) / 100,
    ephemeralStorageCostUsd: Math.round(ephemeralStorageCostUsd * 100) / 100,
    freeTierSkippedForProvisionedConcurrency: hasProvisionedConcurrency,
    monthlyCostUsd:
      Math.round((requestCostUsd + durationCostUsd + provisionedConcurrencyCostUsd + ephemeralStorageCostUsd) * 100) / 100,
  };
}

// ── API Gateway ────────────────────────────────────────────────────────────

/**
 * 5단계: API Gateway는 "요청당 과금"이 기본이고, 데이터 전송(아웃바운드)은 이 모듈의
 * computeInternetEgressCost(일반 AWS 데이터 전송 요금)를 그대로 쓴다 — 공식 가격 페이지 예시가
 * "$0.09/GB"를 쓰는 걸로 교차 확인했고, 이는 INTERNET_EGRESS_TRANSFER_TIERS 첫 구간과 같은 단가다.
 * HTTP API와 REST API는 완전히 다른 가격 체계를 쓴다(사용자가 둘 중 하나를 고른다).
 *
 * 가격은 AWS Price List Bulk API에서 직접 확인(2026-12-16, us-east-1, servicecode
 * "AmazonApiGateway", SKU "FC2TWT2UEPTBKVBX"(HTTP API, usagetype
 * "USE1-ApiGatewayHttpRequest") / "KKDZ3TFSXUSMCZ3A"(REST API, usagetype
 * "USE1-ApiGatewayRequest")). AWS 공식 가격 페이지(https://aws.amazon.com/api-gateway/pricing/)의
 * 예시 계산과 교차 검증 완료(예: REST "5 million * $3.50/million = $17.50", HTTP "300 million *
 * $1.00/million = $300"). WebSocket API는 이 캔버스에 별도 컴포넌트 타입이 없어서 범위 밖이다.
 *
 * 무료 제공량(REST/HTTP 각각 월 100만 건)은 Lambda/CDN의 상시 무료 제공량과 달리 "신규 AWS
 * 고객에게 가입 후 12개월만" 적용되는 한시적 혜택이라, 상시 적용을 가정할 수 없어 반영하지 않는다
 * (성우 결정, 2026-12-16) — 그만큼 계산값은 실제보다 보수적으로(약간 높게) 나올 수 있다.
 */
export type ApiGatewayType = "HTTP" | "REST";
/** AWS가 새 API를 만들 때 권장하는 기본값(HTTP API — REST API보다 저렴하고 기능이 더 최신). */
export const DEFAULT_API_GATEWAY_TYPE: ApiGatewayType = "HTTP";

interface RequestPriceTier {
  upToRequests: number;
  usdPerMillion: number;
}

const API_GATEWAY_HTTP_TIERS: RequestPriceTier[] = [
  { upToRequests: 300_000_000, usdPerMillion: 1.0 },
  { upToRequests: Infinity, usdPerMillion: 0.9 },
];

const API_GATEWAY_REST_TIERS: RequestPriceTier[] = [
  { upToRequests: 333_000_000, usdPerMillion: 3.5 },
  { upToRequests: 1_000_000_000, usdPerMillion: 2.8 },
  { upToRequests: 20_000_000_000, usdPerMillion: 2.38 },
  { upToRequests: Infinity, usdPerMillion: 1.51 },
];

function computeTieredRequestCostUsd(monthlyRequests: number, tiers: RequestPriceTier[]): number {
  let remaining = monthlyRequests;
  let previousThreshold = 0;
  let cost = 0;
  for (const tier of tiers) {
    const tierSize = tier.upToRequests - previousThreshold;
    const requestsInTier = Math.min(remaining, tierSize);
    cost += (requestsInTier / 1_000_000) * tier.usdPerMillion;
    remaining -= requestsInTier;
    previousThreshold = tier.upToRequests;
    if (remaining <= 0) break;
  }
  return cost;
}

export interface ApiGatewayCostInput {
  /** 이 API Gateway로 들어오는(= node.in, 엣지 기준) RPS. 들어오는 선이 없으면 0. */
  rps: number;
  apiType: ApiGatewayType;
}

export interface ApiGatewayCostResult {
  monthlyRequests: number;
  monthlyCostUsd: number;
}

/**
 * NAT Gateway/Lambda와 같은 이유로, rps가 0이어도 "계산 못 함"이 아니라 실제로 $0(고정 요금이 없는
 * 요청당 과금이라 트래픽이 없으면 정말 0원)으로 계속 계산한다 — 호출하는 쪽이 isPartial/partialNote로
 * "계산 안 됨"과 구분해서 보여줘야 한다.
 */
export function computeApiGatewayCost(input: ApiGatewayCostInput): ApiGatewayCostResult {
  const monthlyRequests = input.rps * SECONDS_PER_MONTH;
  const tiers = input.apiType === "REST" ? API_GATEWAY_REST_TIERS : API_GATEWAY_HTTP_TIERS;
  const monthlyCostUsd = computeTieredRequestCostUsd(monthlyRequests, tiers);
  return {
    monthlyRequests: Math.round(monthlyRequests * 100) / 100,
    monthlyCostUsd: Math.round(monthlyCostUsd * 100) / 100,
  };
}

// ── App Runner ─────────────────────────────────────────────────────────────

/**
 * 7단계: App Runner는 Fargate처럼 vCPU/메모리를 직접 고르지만(프리셋 카탈로그 아님), 과금 구조는
 * "요청을 실제로 처리 중인 Active 인스턴스"(vCPU+메모리 둘 다 과금)와 "최소로 켜둔 Provisioned
 * 인스턴스"(메모리만 과금, 트래픽이 없어도 계속 붙음)로 나뉜다는 점이 FARGATE/NAT_GATEWAY와 다르다.
 * us-east-1에서는 Active/Provisioned의 GB-시간 단가가 우연히 같아서(둘 다 $0.007), "인스턴스
 * 하나당 메모리는 Active든 Provisioned든 딱 한 번만 과금된다(max(활성, 최소) 개)"로 단순화해도
 * AWS 공식 예제 계산과 정확히 들어맞는다(아래 CostOutcome 계산식 참고) — "Active 쪽에서 낸 요금을
 * Provisioned 쪽에서 빼준다"는 AWS 공식 예제의 차감식과 수학적으로 동치.
 *
 * 가격은 AWS Price List Bulk API에서 직접 확인(2026-12-16, us-east-1, servicecode "AWSAppRunner",
 * SKU "8FZ3ANRH34DG5WJ2"(vCPU, usagetype "USE1-AppRunner-vCPU-hours") / "DH9DXBVSTZFG449B"(Active
 * GB, usagetype "USE1-AppRunner-GB-hours") / "YYWUT3AQDJMRWWGA"(Provisioned GB, usagetype
 * "USE1-AppRunner-Provisioned-GB-hours")). AWS 공식 가격 페이지(https://aws.amazon.com/apprunner/pricing/)의
 * 예시 계산과 교차 검증 완료(1 vCPU/2GB 기준 숫자가 정확히 일치).
 *
 * 빌드 시간(분당 $0.005, SKU "HVVA7M22NCWEH496")과 자동 배포 월 $1/파이프라인(SKU
 * "GAPMZ4VJNXNWKVJS")은 배포 파이프라인 비용이라 이 캔버스(아키텍처 설계/트래픽 비용)의 범위 밖으로
 * 보고 반영하지 않는다.
 */
export const APP_RUNNER_VCPU_HOURLY_USD = 0.064;
export const APP_RUNNER_GB_HOURLY_USD = 0.007;
const APP_RUNNER_HOURS_PER_MONTH = 730;

/** AWS 공식 문서의 App Runner vCPU/메모리 조합 표. 출처: https://aws.amazon.com/apprunner/pricing/ */
export const APP_RUNNER_VALID_COMBOS: { vcpu: number; memoryOptionsGb: number[] }[] = [
  { vcpu: 0.25, memoryOptionsGb: [0.5, 1] },
  { vcpu: 0.5, memoryOptionsGb: [1] },
  { vcpu: 1, memoryOptionsGb: [2, 3, 4] },
  { vcpu: 2, memoryOptionsGb: [4, 6] },
  { vcpu: 4, memoryOptionsGb: [8, 10, 12] },
];

export const APP_RUNNER_VALID_VCPU_OPTIONS: number[] = APP_RUNNER_VALID_COMBOS.map((combo) => combo.vcpu);

/** 고른 vCPU에서 고를 수 있는 메모리(GB) 목록 — 인스펙터의 메모리 드롭다운이 이 목록만 보여준다. */
export function getAppRunnerMemoryOptionsGb(vcpu: number): number[] {
  return APP_RUNNER_VALID_COMBOS.find((candidate) => candidate.vcpu === vcpu)?.memoryOptionsGb ?? [];
}

export function isValidAppRunnerCombo(vcpu: number, memoryGb: number): boolean {
  return getAppRunnerMemoryOptionsGb(vcpu).includes(memoryGb);
}

/**
 * AWS 콘솔이 App Runner 서비스를 새로 만들 때 기본으로 적용하는 "인스턴스당 최대 동시 요청 수"
 * (공식 가격 페이지의 모든 예시 계산이 이 값을 기준으로 한다). 성우 결정(2026-12-16): 사용자가
 * 직접 바꿀 수 있게 하되, 비워두면 이 기본값을 쓴다.
 */
export const DEFAULT_APP_RUNNER_MAX_CONCURRENCY = 80;
/** App Runner 자체 오토스케일링 설정의 기본 최소 인스턴스 수(AWS 콘솔 기본값). */
export const DEFAULT_APP_RUNNER_MIN_INSTANCE_COUNT = 1;

export interface AppRunnerCostInput {
  /** 이 App Runner 노드로 들어오는(= node.in, 엣지 기준) RPS. 들어오는 선이 없으면 0. */
  rps: number;
  vcpu: number;
  memoryGb: number;
  /** 트래픽이 없어도 항상 켜져 있는 최소 인스턴스 수. */
  minInstanceCount: number;
  /** 인스턴스 하나가 동시에 처리할 수 있는 최대 요청 수. */
  maxConcurrency: number;
}

export interface AppRunnerCostResult {
  /** 트래픽을 실제로 처리하느라 떠 있는 인스턴스 수(= ceil(rps / maxConcurrency), 최소 1). rps가 0이면 0. */
  activeInstanceCount: number;
  /** 메모리 요금이 붙는 인스턴스 수(= max(activeInstanceCount, minInstanceCount)). */
  billedMemoryInstanceCount: number;
  vcpuMonthlyCostUsd: number;
  memoryMonthlyCostUsd: number;
  monthlyCostUsd: number;
}

export function computeAppRunnerCost(input: AppRunnerCostInput): AppRunnerCostResult {
  const activeInstanceCount = input.rps > 0 ? Math.max(1, Math.ceil(input.rps / input.maxConcurrency)) : 0;
  const billedMemoryInstanceCount = Math.max(activeInstanceCount, input.minInstanceCount);

  const vcpuMonthlyCostUsd = input.vcpu * APP_RUNNER_VCPU_HOURLY_USD * APP_RUNNER_HOURS_PER_MONTH * activeInstanceCount;
  const memoryMonthlyCostUsd = input.memoryGb * APP_RUNNER_GB_HOURLY_USD * APP_RUNNER_HOURS_PER_MONTH * billedMemoryInstanceCount;

  return {
    activeInstanceCount,
    billedMemoryInstanceCount,
    vcpuMonthlyCostUsd: Math.round(vcpuMonthlyCostUsd * 100) / 100,
    memoryMonthlyCostUsd: Math.round(memoryMonthlyCostUsd * 100) / 100,
    monthlyCostUsd: Math.round((vcpuMonthlyCostUsd + memoryMonthlyCostUsd) * 100) / 100,
  };
}

// ── DynamoDB (On-Demand) ──────────────────────────────────────────────────

/**
 * 9단계: DynamoDB는 On-Demand(요청당 과금) 모드만 구현한다 — Provisioned(WCU/RCU 예약 +
 * 오토스케일링) 모드는 이 캔버스에 없는 새로운 입력 개념(용량 예약치, 오토스케일링 목표)이 필요해서
 * 범위 밖(성우 결정, 2026-12-16 — 6절 백로그로 남긴다).
 *
 * 가격은 AWS Price List Bulk API에서 직접 확인(2026-12-16, us-east-1, servicecode
 * "AmazonDynamoDB", SKU "FGXVD96DKJMUASY3"(Write Request Units, usagetype "WriteRequestUnits",
 * $0.625/백만) / "4W4ZMC46EHE8XTTZ"(Read Request Units, usagetype "ReadRequestUnits",
 * $0.125/백만) / "F3E2EDSYC6ZNW7XP"(TimedStorage-ByteHrs, 첫 25GB-월 무료 이후 $0.25/GB-월)).
 * AWS 공식 가격 페이지(https://aws.amazon.com/dynamodb/pricing/on-demand/)의 "On-Demand 간단
 * 예시"(3.55M 쓰기 → $2.22, 3.55M 읽기 → $0.44)와 교차 검증 완료 — 아이템 크기 1KB·강한 일관성
 * 읽기로 계산하면 정확히 같은 숫자가 나온다(3.55 × $0.625 = $2.21875 ≈ $2.22, 3.55 × $0.125 =
 * $0.44375 ≈ $0.44).
 *
 * 요청 단위 환산(AWS 공식 문서 그대로): 쓰기는 1KB까지(올림)마다 1 WRU. 읽기는 4KB까지(올림)마다
 * 강한 일관성(Strongly Consistent)이면 1 RRU, 최종 일관성(Eventually Consistent, AWS
 * 기본 동작)이면 그 절반인 0.5 RRU. 트랜잭션 읽기/쓰기(단가 2배)는 이 캔버스에 트랜잭션 여부를
 * 구분할 입력이 없어서 범위 밖(백로그).
 */
export const DYNAMODB_WRITE_REQUEST_UNIT_PER_MILLION_USD = 0.625;
export const DYNAMODB_READ_REQUEST_UNIT_PER_MILLION_USD = 0.125;
export const DYNAMODB_STORAGE_GB_MONTH_USD = 0.25;
export const DYNAMODB_FREE_STORAGE_GB = 25;

/** 1 WRU가 커버하는 쓰기 크기(KB) — AWS 공식 문서 그대로. */
const DYNAMODB_WRU_ITEM_SIZE_KB = 1;
/** 1 RRU(강한 일관성 기준)가 커버하는 읽기 크기(KB) — AWS 공식 문서 그대로. */
const DYNAMODB_RRU_ITEM_SIZE_KB = 4;

/** 성우 결정(2026-12-16): App Runner 동시성 필드와 같은 패턴 — 기본값을 제공하되 노드별로 직접 바꿀 수 있다. */
export const DEFAULT_DYNAMODB_ITEM_SIZE_KB = 1;
/** 전체 요청 중 쓰기 비율(%) 기본값 — 일반적인 읽기 위주 OLTP 워크로드를 가정(가정값). */
export const DEFAULT_DYNAMODB_WRITE_RATIO_PERCENT = 20;
/** AWS가 GetItem/Query에서 기본으로 쓰는 읽기 일관성 모드(더 저렴함). */
export const DEFAULT_DYNAMODB_CONSISTENCY: "EVENTUAL" | "STRONG" = "EVENTUAL";

export interface DynamoDbCostInput {
  /** 이 DynamoDB 노드로 들어오는 RPS(읽기+쓰기 합계). */
  rps: number;
  /** 평균 아이템 크기(KB). */
  itemSizeKb: number;
  /** 전체 요청 중 쓰기 비율(%, 0~100). 나머지는 읽기로 본다. */
  writeRatioPercent: number;
  /** 읽기 일관성 모드. */
  consistency: "EVENTUAL" | "STRONG";
  /** 테이블에 저장된 데이터량(GB). 비워두면(undefined) 스토리지 요금은 0으로 본다(하한값 원칙). */
  storageGb?: number;
}

export interface DynamoDbCostResult {
  writeRequestUnitsPerRequest: number;
  readRequestUnitsPerRequest: number;
  monthlyWriteRequestUnits: number;
  monthlyReadRequestUnits: number;
  writeMonthlyCostUsd: number;
  readMonthlyCostUsd: number;
  billableStorageGb: number;
  storageMonthlyCostUsd: number;
  monthlyCostUsd: number;
}

export function computeDynamoDbCost(input: DynamoDbCostInput): DynamoDbCostResult {
  const writeRatio = Math.min(100, Math.max(0, input.writeRatioPercent)) / 100;
  const writeRps = input.rps * writeRatio;
  const readRps = input.rps * (1 - writeRatio);

  const writeRequestUnitsPerRequest = Math.max(1, Math.ceil(input.itemSizeKb / DYNAMODB_WRU_ITEM_SIZE_KB));
  const readBlockUnits = Math.max(1, Math.ceil(input.itemSizeKb / DYNAMODB_RRU_ITEM_SIZE_KB));
  const readRequestUnitsPerRequest = input.consistency === "STRONG" ? readBlockUnits : readBlockUnits * 0.5;

  const monthlyWriteRequestUnits = writeRps * SECONDS_PER_MONTH * writeRequestUnitsPerRequest;
  const monthlyReadRequestUnits = readRps * SECONDS_PER_MONTH * readRequestUnitsPerRequest;

  const writeMonthlyCostUsd = (monthlyWriteRequestUnits / 1_000_000) * DYNAMODB_WRITE_REQUEST_UNIT_PER_MILLION_USD;
  const readMonthlyCostUsd = (monthlyReadRequestUnits / 1_000_000) * DYNAMODB_READ_REQUEST_UNIT_PER_MILLION_USD;

  const billableStorageGb = Math.max(0, (input.storageGb ?? 0) - DYNAMODB_FREE_STORAGE_GB);
  const storageMonthlyCostUsd = billableStorageGb * DYNAMODB_STORAGE_GB_MONTH_USD;

  const monthlyCostUsd = writeMonthlyCostUsd + readMonthlyCostUsd + storageMonthlyCostUsd;

  return {
    writeRequestUnitsPerRequest,
    readRequestUnitsPerRequest,
    monthlyWriteRequestUnits,
    monthlyReadRequestUnits,
    writeMonthlyCostUsd: Math.round(writeMonthlyCostUsd * 100) / 100,
    readMonthlyCostUsd: Math.round(readMonthlyCostUsd * 100) / 100,
    billableStorageGb,
    storageMonthlyCostUsd: Math.round(storageMonthlyCostUsd * 100) / 100,
    monthlyCostUsd: Math.round(monthlyCostUsd * 100) / 100,
  };
}

// ── S3 (Simple Storage Service) ─────────────────────────────────────────

/**
 * 10단계: S3는 스토리지 클래스별로 "저장료(GB-월)"와 "요청료(PUT/COPY/POST/LIST vs GET/기타)"가
 * 각각 다른 단가 구조다. 이번 구현 범위는 성우 결정(2026-12-16)에 따라 Standard/Standard-IA/
 * Glacier(클래식) 3개 클래스로 좁힌다(Standard-IA의 One Zone 변형, Glacier Instant
 * Retrieval/Deep Archive 변형, Intelligent-Tiering은 제외).
 *
 * Glacier(클래식)의 검색(Retrieval) 요금(Expedited/Standard/Bulk 티어별 GB당 단가)과 최소 90일
 * 저장 보장 위반 시 조기 삭제 수수료는 이번 구현에서 제외한다(성우 결정, 2026-12-16 — 6절
 * 백로그로 남긴다) — 저장료 + 요청료만 반영한다.
 *
 * 가격은 AWS Price List Bulk API에서 직접 확인(2026-12-16, us-east-1, servicecode "AmazonS3"):
 * - Standard 저장료(SKU "WP9ANXZGBYYSGJEA", usagetype "TimedStorage-ByteHrs"): 첫 50TB(0~51,200GB)
 *   $0.023/GB, 다음 450TB(51,200~512,000GB) $0.022/GB, 500TB(512,000GB) 초과 $0.021/GB.
 * - Standard 요청료: PUT/COPY/POST/LIST(SKU "E9YHNFENF4XQBZR6", usagetype "Requests-Tier1")
 *   1,000건당 $0.005 / GET·기타(SKU "ZWQ6Q48CRJXX4FXE", usagetype "Requests-Tier2") 10,000건당
 *   $0.004.
 * - Standard-IA 저장료(SKU "379GYJUQ5WFBUYGM", usagetype "TimedStorage-SIA-ByteHrs") 전구간
 *   $0.0125/GB(누진 구간 없음). 요청료: PUT/COPY/POST/LIST(SKU "FNYHUPR3T466JJYM") 1,000건당
 *   $0.01 / GET·기타(SKU "GWU4HUHFNSRYMYNK") 10,000건당 $0.01.
 * - Glacier(클래식) 저장료(SKU "ZGASJWMFVH7NM8RK", usagetype "TimedStorage-GlacierByteHrs")
 *   전구간 $0.0036/GB. 요청료: PUT(SKU "ETMMA5922DBD756V") 1,000건당 $0.03 / GET·기타(SKU
 *   "MCSM8FJDHGJSZXJQ") 10,000건당 $0.004.
 *
 * S3 Price List에는 상시 무료 제공량이 없다(신규 가입 12개월 한정 프리티어만 있고, 이 프로젝트의
 * 기존 정책상 그런 한시적 혜택은 반영하지 않는다 — EC2/RDS 프리셋 타입과 동일한 정책).
 * 출처: https://aws.amazon.com/s3/pricing/
 */
export type S3StorageClass = "STANDARD" | "STANDARD_IA" | "GLACIER";
/** AWS 콘솔이 새 버킷을 만들 때 기본으로 선택하는 클래스. */
export const DEFAULT_S3_STORAGE_CLASS: S3StorageClass = "STANDARD";

/**
 * 성우 결정(2026-12-16): DynamoDB의 쓰기 비율과 같은 패턴 — 전체 요청 중 "쓰기 계열(PUT/COPY/
 * POST/LIST)" 비율. 기본값은 정적 자산 호스팅처럼 읽기(GET) 위주인 워크로드를 가정(가정값).
 */
export const DEFAULT_S3_PUT_RATIO_PERCENT = 10;

const S3_STANDARD_STORAGE_TIERS: { upToGb: number; usdPerGb: number }[] = [
  { upToGb: 51_200, usdPerGb: 0.023 },
  { upToGb: 512_000, usdPerGb: 0.022 },
  { upToGb: Infinity, usdPerGb: 0.021 },
];

function computeTieredS3StorageCostUsd(storageGb: number): number {
  let remaining = storageGb;
  let previousThreshold = 0;
  let cost = 0;
  for (const tier of S3_STANDARD_STORAGE_TIERS) {
    const tierSizeGb = tier.upToGb - previousThreshold;
    const gbInTier = Math.min(remaining, tierSizeGb);
    cost += gbInTier * tier.usdPerGb;
    remaining -= gbInTier;
    previousThreshold = tier.upToGb;
    if (remaining <= 0) break;
  }
  return cost;
}

const S3_STANDARD_IA_STORAGE_GB_MONTH_USD = 0.0125;
const S3_GLACIER_STORAGE_GB_MONTH_USD = 0.0036;

const S3_PUT_COST_PER_REQUEST_USD: Record<S3StorageClass, number> = {
  STANDARD: 0.000005,
  STANDARD_IA: 0.00001,
  GLACIER: 0.00003,
};
const S3_GET_COST_PER_REQUEST_USD: Record<S3StorageClass, number> = {
  STANDARD: 0.0000004,
  STANDARD_IA: 0.0000001,
  GLACIER: 0.0000004,
};

export interface S3CostInput {
  /** 이 S3 노드로 들어오는 RPS(PUT+GET 합계). */
  rps: number;
  storageClass: S3StorageClass;
  /** 전체 요청 중 PUT/COPY/POST/LIST 비율(%, 0~100). 나머지는 GET/기타로 본다. */
  putRatioPercent: number;
  /** 버킷에 저장된 데이터량(GB). 비워두면(undefined) 스토리지 요금은 0으로 본다(하한값 원칙). */
  storageGb?: number;
}

export interface S3CostResult {
  monthlyPutRequests: number;
  monthlyGetRequests: number;
  requestMonthlyCostUsd: number;
  storageMonthlyCostUsd: number;
  monthlyCostUsd: number;
}

export function computeS3Cost(input: S3CostInput): S3CostResult {
  const putRatio = Math.min(100, Math.max(0, input.putRatioPercent)) / 100;
  const putRps = input.rps * putRatio;
  const getRps = input.rps * (1 - putRatio);

  const monthlyPutRequests = putRps * SECONDS_PER_MONTH;
  const monthlyGetRequests = getRps * SECONDS_PER_MONTH;

  const requestMonthlyCostUsd =
    monthlyPutRequests * S3_PUT_COST_PER_REQUEST_USD[input.storageClass] +
    monthlyGetRequests * S3_GET_COST_PER_REQUEST_USD[input.storageClass];

  const storageGb = input.storageGb ?? 0;
  let storageMonthlyCostUsd: number;
  if (input.storageClass === "STANDARD") {
    storageMonthlyCostUsd = computeTieredS3StorageCostUsd(storageGb);
  } else if (input.storageClass === "STANDARD_IA") {
    storageMonthlyCostUsd = storageGb * S3_STANDARD_IA_STORAGE_GB_MONTH_USD;
  } else {
    storageMonthlyCostUsd = storageGb * S3_GLACIER_STORAGE_GB_MONTH_USD;
  }

  const monthlyCostUsd = requestMonthlyCostUsd + storageMonthlyCostUsd;

  return {
    monthlyPutRequests: Math.round(monthlyPutRequests * 100) / 100,
    monthlyGetRequests: Math.round(monthlyGetRequests * 100) / 100,
    requestMonthlyCostUsd: Math.round(requestMonthlyCostUsd * 100) / 100,
    storageMonthlyCostUsd: Math.round(storageMonthlyCostUsd * 100) / 100,
    monthlyCostUsd: Math.round(monthlyCostUsd * 100) / 100,
  };
}

// ── SQS (Simple Queue Service) ──────────────────────────────────────────

/**
 * 10단계: SQS는 "메시지" 자체가 아니라 "API 요청"(SendMessage/ReceiveMessage/DeleteMessage 등
 * 각각 1건) 단위로 과금된다. 메시지 1건이 보통 몇 번의 요청을 발생시키는지는 폴링 방식/배치
 * 설정에 따라 갈려서, App Runner의 동시성 필드와 같은 패턴으로 기본값(3건 = Send+Receive+Delete)을
 * 두고 사용자가 직접 바꿀 수 있게 한다(성우 결정, 2026-12-16).
 *
 * 가격은 AWS Price List Bulk API에서 직접 확인(2026-12-16, us-east-1, servicecode
 * "AWSQueueService"): 표준 큐(SKU "8RN6B8U4MERHRXP3") 100만 건당 $0.40, FIFO 큐(SKU
 * "624ZQ7K46KHFAD9Y") 100만 건당 $0.50. 무료 제공량(SKU "MNCJEPJRCSC9RFY2") 월 100만 건 —
 * Lambda처럼 리전/큐 전체에 걸친 상시(12개월 한정이 아닌) 무료 제공량이라 반영한다(Lambda/CDN과
 * 같은 정책, 성우 결정 2026-12-11 연장 적용).
 * 출처: https://aws.amazon.com/sqs/pricing/
 */
export type SqsQueueType = "STANDARD" | "FIFO";
/** AWS 콘솔이 새 큐를 만들 때 기본으로 선택하는 종류. */
export const DEFAULT_SQS_QUEUE_TYPE: SqsQueueType = "STANDARD";
/** 메시지 1건당 평균 API 요청 수 기본값 — Send + Receive + Delete 3단계 기준(가정값). */
export const DEFAULT_SQS_REQUESTS_PER_MESSAGE = 3;

export const SQS_STANDARD_PER_MILLION_REQUESTS_USD = 0.4;
export const SQS_FIFO_PER_MILLION_REQUESTS_USD = 0.5;
export const SQS_FREE_REQUESTS_PER_MONTH = 1_000_000;

export interface SqsCostInput {
  /** 이 큐로 들어오는 메시지 RPS(요청이 아니라 메시지 기준). */
  messageRps: number;
  queueType: SqsQueueType;
  /** 메시지 1건당 평균 API 요청 수(Send+Receive+Delete 등 합계). */
  requestsPerMessage: number;
}

export interface SqsCostResult {
  monthlyRequests: number;
  billableRequests: number;
  monthlyCostUsd: number;
}

export function computeSqsCost(input: SqsCostInput): SqsCostResult {
  const monthlyRequests = input.messageRps * input.requestsPerMessage * SECONDS_PER_MONTH;
  const billableRequests = Math.max(0, monthlyRequests - SQS_FREE_REQUESTS_PER_MONTH);
  const ratePerMillion = input.queueType === "FIFO" ? SQS_FIFO_PER_MILLION_REQUESTS_USD : SQS_STANDARD_PER_MILLION_REQUESTS_USD;
  const monthlyCostUsd = (billableRequests / 1_000_000) * ratePerMillion;

  return {
    monthlyRequests: Math.round(monthlyRequests * 100) / 100,
    billableRequests: Math.round(billableRequests * 100) / 100,
    monthlyCostUsd: Math.round(monthlyCostUsd * 100) / 100,
  };
}

// ── SNS (Simple Notification Service) ───────────────────────────────────

/**
 * 10단계: SNS 비용은 "발행(Publish) 요청" + "구독자별 전달(Delivery)" 두 축이다. 전달 요금은
 * 구독 프로토콜마다 다른데, SQS/Lambda 구독은 완전히 무료이고 HTTP/HTTPS 구독만 과금된다(이메일/
 * SMS/모바일 푸시는 범위 밖 — 성우와 합의한 설계: "연결된 선 구조로 자동 판단", 2026-12-16).
 * 그래서 사용자가 프로토콜을 직접 입력하는 필드 없이, 이 노드의 출력 엣지가 가리키는 타입을 보고
 * SQS/LAMBDA면 무료, 그 외(HTTP API 서버 역할을 하는 타입들)면 HTTP/HTTPS 유료로 자동 분류한다
 * (node-cost.ts/cost.util.ts가 traffic-rps.ts의 countSnsHttpSubscribers로 센 구독자 수를 넘긴다).
 *
 * 가격은 AWS Price List Bulk API에서 직접 확인(2026-12-16, us-east-1, servicecode "AmazonSNS"):
 * 발행 요청(SKU "QDX8G2WMY9NPXXPG") 월 100만 건 무료 이후 100만 건당 $0.50. HTTP/HTTPS 전달
 * (SKU "5N4XS8YGXD4JGDTN") 월 10만 건 무료 이후 10만 건당 $0.06(=100만 건당 $0.60). SQS 전달
 * (SKU "RN6V7ZMAAKU36Y77")과 Lambda 전달(SKU "CT2KS3UK2VVZNU7J")은 "요금 없음"이라고 가격표에
 * 명시돼 있다. 발행 무료 제공량은 Lambda/SQS처럼 상시(12개월 한정이 아닌) 혜택이라 반영한다.
 * 출처: https://aws.amazon.com/sns/pricing/
 */
export const SNS_PUBLISH_PER_MILLION_REQUESTS_USD = 0.5;
export const SNS_FREE_PUBLISH_REQUESTS_PER_MONTH = 1_000_000;
export const SNS_HTTP_DELIVERY_PER_MILLION_USD = 0.6;
export const SNS_FREE_HTTP_DELIVERIES_PER_MONTH = 100_000;

export interface SnsCostInput {
  /** 이 SNS 토픽으로 들어오는 발행 RPS. */
  publishRps: number;
  /** HTTP/HTTPS로 과금되는 구독자 수(SQS/Lambda 구독은 무료라 여기 안 들어간다). */
  httpSubscriberCount: number;
}

export interface SnsCostResult {
  monthlyPublishRequests: number;
  billablePublishRequests: number;
  publishMonthlyCostUsd: number;
  monthlyHttpDeliveries: number;
  billableHttpDeliveries: number;
  deliveryMonthlyCostUsd: number;
  monthlyCostUsd: number;
}

export function computeSnsCost(input: SnsCostInput): SnsCostResult {
  const monthlyPublishRequests = input.publishRps * SECONDS_PER_MONTH;
  const billablePublishRequests = Math.max(0, monthlyPublishRequests - SNS_FREE_PUBLISH_REQUESTS_PER_MONTH);
  const publishMonthlyCostUsd = (billablePublishRequests / 1_000_000) * SNS_PUBLISH_PER_MILLION_REQUESTS_USD;

  const monthlyHttpDeliveries = monthlyPublishRequests * input.httpSubscriberCount;
  const billableHttpDeliveries = Math.max(0, monthlyHttpDeliveries - SNS_FREE_HTTP_DELIVERIES_PER_MONTH);
  const deliveryMonthlyCostUsd = (billableHttpDeliveries / 1_000_000) * SNS_HTTP_DELIVERY_PER_MILLION_USD;

  const monthlyCostUsd = publishMonthlyCostUsd + deliveryMonthlyCostUsd;

  return {
    monthlyPublishRequests: Math.round(monthlyPublishRequests * 100) / 100,
    billablePublishRequests: Math.round(billablePublishRequests * 100) / 100,
    publishMonthlyCostUsd: Math.round(publishMonthlyCostUsd * 100) / 100,
    monthlyHttpDeliveries: Math.round(monthlyHttpDeliveries * 100) / 100,
    billableHttpDeliveries: Math.round(billableHttpDeliveries * 100) / 100,
    deliveryMonthlyCostUsd: Math.round(deliveryMonthlyCostUsd * 100) / 100,
    monthlyCostUsd: Math.round(monthlyCostUsd * 100) / 100,
  };
}

// ── Route 53 ─────────────────────────────────────────────────────────────

/**
 * 11단계: Route 53 비용은 "호스팅 영역(Hosted Zone) 월 고정 요금" + "DNS 쿼리 요금" 두 축이다.
 * 성우 결정(2026-12-16): 이 캔버스는 보통 도메인을 하나만 그리므로 "노드 1개 = 호스팅 영역 1개
 * 고정"으로 단순화한다(영역 개수 직접 입력 필드는 TODO — docs/cost-model-report.md 백로그 참고).
 * 쿼리 요금도 라우팅 정책(지연 시간 기반/지리적/가중치)에 따라 단가가 다르지만, 이번엔 "표준 쿼리"
 * 요금만 반영한다(라우팅 정책 선택 필드도 같은 이유로 TODO).
 *
 * 가격은 AWS Price List Bulk API에서 직접 확인(2026-12-16, aws-other 리전 — Route 53 호스팅
 * 영역/쿼리 요금은 리전이 없는 전역 상품이라 us-east-1이 아니라 aws-other 파일에 있다, servicecode
 * "AmazonRoute53"): 호스팅 영역(SKU "KVPGEJE88UW8S779", usagetype "HostedZone") 첫 25개까지
 * 영역당 월 $0.50, 그 이상은 영역당 월 $0.10(이 프로젝트는 영역 1개 고정이라 항상 첫 구간 단가만
 * 쓴다). 표준 쿼리(SKU "JHRA6QBEDT9FZVT5", usagetype "DNS-Queries") 월 10억 건까지 100만 건당
 * $0.40, 그 이상은 100만 건당 $0.20. 무료 제공량 없음(가격표에 명시된 상시 무료 제공량이 없다).
 * 출처: https://aws.amazon.com/route53/pricing/
 */
const ROUTE53_HOSTED_ZONE_MONTHLY_USD = 0.5;
const ROUTE53_QUERY_TIER_THRESHOLD = 1_000_000_000;
const ROUTE53_QUERY_PER_MILLION_USD_TIER1 = 0.4;
const ROUTE53_QUERY_PER_MILLION_USD_TIER2 = 0.2;

export interface Route53CostInput {
  /** 이 호스팅 영역으로 들어오는 표준 DNS 쿼리 RPS. */
  queryRps: number;
}

export interface Route53CostResult {
  monthlyQueries: number;
  queryMonthlyCostUsd: number;
  hostedZoneMonthlyCostUsd: number;
  monthlyCostUsd: number;
}

export function computeRoute53Cost(input: Route53CostInput): Route53CostResult {
  const monthlyQueries = input.queryRps * SECONDS_PER_MONTH;
  const tier1Queries = Math.min(monthlyQueries, ROUTE53_QUERY_TIER_THRESHOLD);
  const tier2Queries = Math.max(0, monthlyQueries - ROUTE53_QUERY_TIER_THRESHOLD);
  const queryMonthlyCostUsd =
    (tier1Queries / 1_000_000) * ROUTE53_QUERY_PER_MILLION_USD_TIER1 + (tier2Queries / 1_000_000) * ROUTE53_QUERY_PER_MILLION_USD_TIER2;

  const hostedZoneMonthlyCostUsd = ROUTE53_HOSTED_ZONE_MONTHLY_USD;
  const monthlyCostUsd = queryMonthlyCostUsd + hostedZoneMonthlyCostUsd;

  return {
    monthlyQueries: Math.round(monthlyQueries * 100) / 100,
    queryMonthlyCostUsd: Math.round(queryMonthlyCostUsd * 100) / 100,
    hostedZoneMonthlyCostUsd: Math.round(hostedZoneMonthlyCostUsd * 100) / 100,
    monthlyCostUsd: Math.round(monthlyCostUsd * 100) / 100,
  };
}

// ── WAF (Web Application Firewall) ──────────────────────────────────────

/**
 * 11단계: WAF 비용은 "Web ACL 월 고정 요금" + "규칙(Rule) 개수 × 규칙당 월 요금" + "요청 처리 요금"
 * 세 축이다. 규칙 개수는 DynamoDB 아이템 크기/App Runner 동시성과 같은 패턴으로 사용자가 직접
 * 입력하는 필드로 두고 기본값을 제공한다(성우 결정, 2026-12-16) — 커스텀 규칙과 관리형 규칙
 * 그룹(각각 1개로 과금)을 합친 "과금 대상 규칙 수"로 본다.
 *
 * 가격은 AWS Price List Bulk API에서 직접 확인(2026-12-16, us-east-1, servicecode "awswaf",
 * 현재 WAFv2 API 기준): Web ACL(SKU "KF2QAJUBXF7XNYSM", usagetype "USE1-WebACLV2") 월 $5.00.
 * 규칙(SKU "JGH3VFMTQFNJUV5W", usagetype "USE1-RuleV2") 규칙당 월 $1.00. 요청 처리(SKU
 * "3T4KMURJGZDP3439", usagetype "USE1-RequestV2-Tier0") 100만 건당 $0.60. 무료 제공량 없음.
 * 출처: https://aws.amazon.com/waf/pricing/
 */
export const DEFAULT_WAF_RULE_COUNT = 1;

const WAF_WEB_ACL_MONTHLY_USD = 5;
const WAF_RULE_MONTHLY_USD = 1;
const WAF_REQUEST_PER_MILLION_USD = 0.6;

export interface WafCostInput {
  /** 이 Web ACL이 검사하는 요청 RPS. */
  rps: number;
  ruleCount: number;
}

export interface WafCostResult {
  webAclMonthlyCostUsd: number;
  ruleMonthlyCostUsd: number;
  monthlyRequests: number;
  requestMonthlyCostUsd: number;
  monthlyCostUsd: number;
}

export function computeWafCost(input: WafCostInput): WafCostResult {
  const webAclMonthlyCostUsd = WAF_WEB_ACL_MONTHLY_USD;
  const ruleMonthlyCostUsd = Math.max(0, input.ruleCount) * WAF_RULE_MONTHLY_USD;

  const monthlyRequests = input.rps * SECONDS_PER_MONTH;
  const requestMonthlyCostUsd = (monthlyRequests / 1_000_000) * WAF_REQUEST_PER_MILLION_USD;

  const monthlyCostUsd = webAclMonthlyCostUsd + ruleMonthlyCostUsd + requestMonthlyCostUsd;

  return {
    webAclMonthlyCostUsd: Math.round(webAclMonthlyCostUsd * 100) / 100,
    ruleMonthlyCostUsd: Math.round(ruleMonthlyCostUsd * 100) / 100,
    monthlyRequests: Math.round(monthlyRequests * 100) / 100,
    requestMonthlyCostUsd: Math.round(requestMonthlyCostUsd * 100) / 100,
    monthlyCostUsd: Math.round(monthlyCostUsd * 100) / 100,
  };
}

// ── Global Accelerator ──────────────────────────────────────────────────

/**
 * 11단계: Global Accelerator 비용은 원래 "액셀러레이터 시간당 고정 요금" + "리전 쌍(출발지→도착지)별
 * 데이터 전송 프리미엄(GB당, 쌍마다 단가가 다름)" 두 축인데, 이 프로젝트는 "단일 리전" 단순화 전제라
 * 리전 쌍 개념 자체를 모델링하지 않는다 — 성우 결정(2026-12-16): 고정 요금만 반영하고, 데이터 전송
 * 프리미엄은 범위 밖으로 제외하며 그 사실을 excludedItemsNote로 항상 표시한다.
 *
 * 가격은 AWS Price List Bulk API에서 직접 확인(2026-12-16, aws-other 리전 — 전역 상품, servicecode
 * "AWSGlobalAccelerator"): 고정 요금(SKU "CCPK7CE8AERPKWBM", usagetype
 * "Global-Accelerator-fixed-fee") 시간당 $0.025. 데이터 전송 프리미엄은 리전 쌍마다 수십~수백 개의
 * 별도 SKU(예: "NA-EU-OUT-Bytes-Internet")로 나뉘어 있어 이번 범위에서 제외한다.
 * 출처: https://aws.amazon.com/global-accelerator/pricing/
 */
const GLOBAL_ACCELERATOR_HOURLY_USD = 0.025;
const GLOBAL_ACCELERATOR_HOURS_PER_MONTH = 730;

export interface GlobalAcceleratorCostResult {
  monthlyCostUsd: number;
}

export function computeGlobalAcceleratorCost(): GlobalAcceleratorCostResult {
  const monthlyCostUsd = GLOBAL_ACCELERATOR_HOURLY_USD * GLOBAL_ACCELERATOR_HOURS_PER_MONTH;
  return { monthlyCostUsd: Math.round(monthlyCostUsd * 100) / 100 };
}

// ── Kinesis Data Streams (On-Demand) ────────────────────────────────────

/**
 * 12단계: Kinesis Data Streams는 Provisioned(샤드 수 직접 관리)와 On-Demand(종량제, 샤드 개념
 * 없음) 두 요금 방식이 있는데, 성우 결정(2026-12-16)으로 On-Demand만 구현한다 — API
 * Gateway/DynamoDB On-Demand와 같은 패턴으로, 샤드 개수 입력 없이 RPS만으로 계산한다.
 * 비용은 "스트림-시간 고정 요금" + "수신(Incoming) GB당 요금" + "조회(Outgoing) GB당 요금" 세 축.
 * 평균 레코드 크기(KB)는 NAT Gateway의 호출당 평균 바이트와 같은 패턴 — 기본값을 제공하되 직접
 * 바꿀 수 있다. 조회(Outgoing) 트래픽은 이 스트림에서 나가는 선(컨슈머)의 개수를 SNS의
 * countSnsHttpSubscribers와 같은 방식으로 세어, 각 컨슈머가 전체 데이터를 한 번씩 읽는다고
 * 가정한다(새 필드 없이 엣지 구조로 자동 판단, 성우와 합의한 설계 원칙 재사용).
 *
 * 가격은 AWS Price List Bulk API에서 직접 확인(2026-12-16, us-east-1, servicecode
 * "AmazonKinesis"): 스트림-시간(SKU "S69RFKAH58MYJ6TF", usagetype "OnDemand-StreamHour")
 * 시간당 $0.04. 수신(SKU "826E7FJQWVKN3CBH", usagetype "OnDemand-BilledIncomingBytes") GB당
 * $0.08. 조회(SKU "PNHYMNK9TM59MTU8", usagetype "OnDemand-BilledOutgoingBytes", GetRecords
 * 컨슈머 기준) GB당 $0.04. 무료 제공량 없음.
 * 확장 보관(1~7일, GB-월당 $0.10)·장기 보관(7일 초과, GB-월당 $0.023)·Enhanced Fan-Out 전용
 * 처리량·Kinesis Data Streams Advantage/신규 Channel(S3/S3 Tables 목적지) 요금은 범위 밖 —
 * 기본 24시간 보관은 무료라 반영할 요금 자체가 없고, 나머지는 선택적 고급 기능이다.
 * 출처: https://aws.amazon.com/kinesis/data-streams/pricing/
 */
export const DEFAULT_KINESIS_AVG_RECORD_SIZE_KB = 5;

const KINESIS_STREAM_HOUR_USD = 0.04;
const KINESIS_HOURS_PER_MONTH = 730;
const KINESIS_INCOMING_PER_GB_USD = 0.08;
const KINESIS_OUTGOING_PER_GB_USD = 0.04;

export interface KinesisDataStreamsCostInput {
  /** 이 스트림으로 들어오는 레코드 RPS. */
  rps: number;
  avgRecordSizeKb: number;
  /** 이 스트림에서 나가는 선(컨슈머) 수 — 각각 전체 데이터를 한 번씩 읽는다고 가정. */
  consumerCount: number;
}

export interface KinesisDataStreamsCostResult {
  streamHourMonthlyCostUsd: number;
  monthlyIncomingGb: number;
  incomingMonthlyCostUsd: number;
  monthlyOutgoingGb: number;
  outgoingMonthlyCostUsd: number;
  monthlyCostUsd: number;
}

export function computeKinesisDataStreamsCost(input: KinesisDataStreamsCostInput): KinesisDataStreamsCostResult {
  const streamHourMonthlyCostUsd = KINESIS_STREAM_HOUR_USD * KINESIS_HOURS_PER_MONTH;

  const monthlyIncomingGb = (input.rps * input.avgRecordSizeKb * SECONDS_PER_MONTH) / KB_PER_GB;
  const incomingMonthlyCostUsd = monthlyIncomingGb * KINESIS_INCOMING_PER_GB_USD;

  const monthlyOutgoingGb = monthlyIncomingGb * Math.max(0, input.consumerCount);
  const outgoingMonthlyCostUsd = monthlyOutgoingGb * KINESIS_OUTGOING_PER_GB_USD;

  const monthlyCostUsd = streamHourMonthlyCostUsd + incomingMonthlyCostUsd + outgoingMonthlyCostUsd;

  return {
    streamHourMonthlyCostUsd: Math.round(streamHourMonthlyCostUsd * 100) / 100,
    monthlyIncomingGb: Math.round(monthlyIncomingGb * 100) / 100,
    incomingMonthlyCostUsd: Math.round(incomingMonthlyCostUsd * 100) / 100,
    monthlyOutgoingGb: Math.round(monthlyOutgoingGb * 100) / 100,
    outgoingMonthlyCostUsd: Math.round(outgoingMonthlyCostUsd * 100) / 100,
    monthlyCostUsd: Math.round(monthlyCostUsd * 100) / 100,
  };
}

// ── Kinesis Data Firehose ───────────────────────────────────────────────

/**
 * 13단계: Firehose는 소스가 Direct PUT이든 Kinesis Data Streams든 "5KB 단위로 반올림한 수신
 * 데이터량(GB)"을 기준으로 같은 티어 요금을 매긴다(성우와 합의: 소스 구분은 캔버스를 그리는 사용자의
 * 설계 선택일 뿐, 요금 계산 로직에는 영향이 없다 — 2026-12-17). 평균 레코드 크기(KB) 가정으로 RPS를
 * GB/월로 환산하는 방식은 Kinesis Data Streams와 동일한 패턴을 재사용한다.
 *
 * 수집 요금은 3단 티어: 월 500,000GB(≈500TB)까지 GB당 $0.029, 다음 1,536,000GB(≈1.5PB)까지 GB당
 * $0.025, 그 이상은 GB당 $0.020 (AWS Price List Bulk API, 2026-12-17, us-east-1, servicecode
 * "AmazonKinesisFirehose", SKU "B674W3KVY282C9AV", usagetype "USE1-BilledBytes", group "Batch
 * Processing"). 이 프로젝트가 다루는 트래픽 규모에서는 사실상 항상 1단 요금만 적용되지만, 정확성을
 * 위해 3단 티어 계산을 그대로 구현한다.
 *
 * 포맷 변환(JSON→Parquet/ORC, 선택 기능, 기본 꺼짐)은 GB당 $0.018 고정(SKU
 * "MHBWEUY8DCMVQ66Y", usagetype "USE1-DFCBilledBytes").
 *
 * 동적 파티셔닝(선택 기능, 기본 꺼짐)은 세 항목 합산(성우 결정 2026-12-17: 세 항목 모두 반영):
 * (1) GB당 처리 요금 $0.02(SKU "WBB3WSH3G5E5NK3F", usagetype "USE1-DPBytesDelivered"),
 * (2) S3 객체 1,000개당 $0.005(SKU "672ZXFMAWFMXFU89", usagetype "USE1-S3DeliveryObjectCount") —
 * 객체 수는 "파티션 키 개수"와 "버퍼 크기(MB)" 두 가정으로 추정(새 입력 필드, 기본값 각각 1개/128MB):
 * 객체 수 = (월 수신 MB ÷ 버퍼 크기) × 파티션 키 개수,
 * (3) JQ 파서 처리 시간당 $0.07(SKU "7EYXASUNJEVDHMAB", usagetype "USE1-MetadataProcessingDuration")
 * — JQ 파서 사용 토글을 켜면 한 달 내내(730시간) 켜져 있다고 가정(성우 결정 2026-12-17).
 * 출처: https://aws.amazon.com/kinesis/data-firehose/pricing/
 */
export const DEFAULT_FIREHOSE_AVG_RECORD_SIZE_KB = 5;
export const DEFAULT_FIREHOSE_PARTITION_KEY_COUNT = 1;
export const DEFAULT_FIREHOSE_BUFFER_SIZE_MB = 128;

const FIREHOSE_INGESTION_TIER1_UPPER_GB = 512_000;
const FIREHOSE_INGESTION_TIER2_UPPER_GB = 2_048_000;
const FIREHOSE_INGESTION_TIER1_USD_PER_GB = 0.029;
const FIREHOSE_INGESTION_TIER2_USD_PER_GB = 0.025;
const FIREHOSE_INGESTION_TIER3_USD_PER_GB = 0.02;
const FIREHOSE_FORMAT_CONVERSION_USD_PER_GB = 0.018;
const FIREHOSE_DYNAMIC_PARTITIONING_USD_PER_GB = 0.02;
const FIREHOSE_S3_OBJECT_USD_PER_THOUSAND = 0.005;
const FIREHOSE_JQ_PARSER_HOURLY_USD = 0.07;
const FIREHOSE_HOURS_PER_MONTH = 730;
const MB_PER_GB = 1_000;

function computeFirehoseIngestionCostUsd(monthlyIngestedGb: number): number {
  let remainingGb = monthlyIngestedGb;
  let costUsd = 0;

  const tier1Gb = Math.min(remainingGb, FIREHOSE_INGESTION_TIER1_UPPER_GB);
  costUsd += tier1Gb * FIREHOSE_INGESTION_TIER1_USD_PER_GB;
  remainingGb -= tier1Gb;

  const tier2Gb = Math.min(remainingGb, FIREHOSE_INGESTION_TIER2_UPPER_GB - FIREHOSE_INGESTION_TIER1_UPPER_GB);
  costUsd += tier2Gb * FIREHOSE_INGESTION_TIER2_USD_PER_GB;
  remainingGb -= tier2Gb;

  costUsd += remainingGb * FIREHOSE_INGESTION_TIER3_USD_PER_GB;

  return costUsd;
}

export interface FirehoseCostInput {
  /** 이 Firehose로 들어오는 레코드 RPS(소스가 Direct PUT이든 Kinesis Data Streams든 동일하게 취급). */
  rps: number;
  avgRecordSizeKb: number;
  formatConversionEnabled: boolean;
  dynamicPartitioningEnabled: boolean;
  /** dynamicPartitioningEnabled일 때만 의미 있음. */
  partitionKeyCount: number;
  /** dynamicPartitioningEnabled일 때만 의미 있음. */
  bufferSizeMb: number;
  /** dynamicPartitioningEnabled일 때만 의미 있음. */
  jqParserEnabled: boolean;
}

export interface FirehoseCostResult {
  monthlyIngestedGb: number;
  ingestionMonthlyCostUsd: number;
  formatConversionMonthlyCostUsd: number;
  dynamicPartitioningProcessingMonthlyCostUsd: number;
  dynamicPartitioningObjectCount: number;
  dynamicPartitioningObjectMonthlyCostUsd: number;
  jqParserMonthlyCostUsd: number;
  monthlyCostUsd: number;
}

export function computeFirehoseCost(input: FirehoseCostInput): FirehoseCostResult {
  const monthlyIngestedGb = (input.rps * input.avgRecordSizeKb * SECONDS_PER_MONTH) / KB_PER_GB;
  const ingestionMonthlyCostUsd = computeFirehoseIngestionCostUsd(monthlyIngestedGb);

  const formatConversionMonthlyCostUsd = input.formatConversionEnabled
    ? monthlyIngestedGb * FIREHOSE_FORMAT_CONVERSION_USD_PER_GB
    : 0;

  let dynamicPartitioningProcessingMonthlyCostUsd = 0;
  let dynamicPartitioningObjectCount = 0;
  let dynamicPartitioningObjectMonthlyCostUsd = 0;
  let jqParserMonthlyCostUsd = 0;

  if (input.dynamicPartitioningEnabled) {
    dynamicPartitioningProcessingMonthlyCostUsd = monthlyIngestedGb * FIREHOSE_DYNAMIC_PARTITIONING_USD_PER_GB;

    const monthlyIngestedMb = monthlyIngestedGb * MB_PER_GB;
    const bufferSizeMb = Math.max(1, input.bufferSizeMb);
    dynamicPartitioningObjectCount = (monthlyIngestedMb / bufferSizeMb) * Math.max(0, input.partitionKeyCount);
    dynamicPartitioningObjectMonthlyCostUsd = (dynamicPartitioningObjectCount / 1_000) * FIREHOSE_S3_OBJECT_USD_PER_THOUSAND;

    if (input.jqParserEnabled) {
      jqParserMonthlyCostUsd = FIREHOSE_JQ_PARSER_HOURLY_USD * FIREHOSE_HOURS_PER_MONTH;
    }
  }

  const monthlyCostUsd =
    ingestionMonthlyCostUsd +
    formatConversionMonthlyCostUsd +
    dynamicPartitioningProcessingMonthlyCostUsd +
    dynamicPartitioningObjectMonthlyCostUsd +
    jqParserMonthlyCostUsd;

  return {
    monthlyIngestedGb: Math.round(monthlyIngestedGb * 100) / 100,
    ingestionMonthlyCostUsd: Math.round(ingestionMonthlyCostUsd * 100) / 100,
    formatConversionMonthlyCostUsd: Math.round(formatConversionMonthlyCostUsd * 100) / 100,
    dynamicPartitioningProcessingMonthlyCostUsd: Math.round(dynamicPartitioningProcessingMonthlyCostUsd * 100) / 100,
    dynamicPartitioningObjectCount: Math.round(dynamicPartitioningObjectCount),
    dynamicPartitioningObjectMonthlyCostUsd: Math.round(dynamicPartitioningObjectMonthlyCostUsd * 100) / 100,
    jqParserMonthlyCostUsd: Math.round(jqParserMonthlyCostUsd * 100) / 100,
    monthlyCostUsd: Math.round(monthlyCostUsd * 100) / 100,
  };
}
