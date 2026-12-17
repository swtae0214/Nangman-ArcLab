import type { ArchitectureGraph, ComponentType, GraphEdge, GraphNode } from "@nangman/shared-types";
import type { Edge, Node } from "@xyflow/react";
import {
  COMPONENT_META,
  DEFAULT_GROUP_HEIGHT,
  DEFAULT_GROUP_WIDTH,
  DEFAULT_LEAF_HEIGHT,
  DEFAULT_LEAF_WIDTH,
  LOGICAL_GROUP_TYPES,
} from "./component-meta";
import { sanitizeStaleGroupChildren, sortParentsBeforeChildren } from "./containment";

const LOGICAL_GROUP_TYPE_SET = new Set<ComponentType>(LOGICAL_GROUP_TYPES);

export interface FlowNodeData extends Record<string, unknown> {
  label: string;
  presetCode?: string;
  /** 9단계: Target Group(논리적 그룹) 소속. React Flow의 Node 타입에는 커스텀 최상위 필드를
   *  못 넣어서 data 안에 두고, 저장 시에는 GraphNode의 최상위 logicalGroupId로 옮긴다. */
  logicalGroupId?: string;
  /** 10단계: 같은 z-index 등급 안에서 앞/뒤 순서를 사용자가 직접 보정하는 값. computeZIndex에서 사용. */
  zOrderBias?: number;
  /** 11단계: TEXT_BOX 전용 — 글자 크기. 다른 타입은 항상 비워둔다. */
  fontSize?: "sm" | "md" | "lg";
  /** 13단계: 이 노드를 "윗단과 끊어진 별도 입구"로 취급하는 직접 지정 RPS. */
  trafficOverrideRps?: number;
  /** 13단계: USER(입구) 노드 전용 — 평상시 평균 RPS. */
  entryAvgRps?: number;
  /** 13단계: USER(입구) 노드 전용 — 피크 배수. */
  entryPeakMultiplier?: number;
  /** F4: USER(입구) 노드 전용 — CDN/LOAD_BALANCER 비용 계산이 공통으로 쓰는 평균 응답 크기(KB). */
  entryAvgResponseSizeKb?: number;
  /** F4: CDN 전용 — 캐시 적중률(%). */
  cdnCacheHitRatioPercent?: number;
  /** F4: LOAD_BALANCER 전용 — 연결 재사용(keep-alive) 여부. */
  albConnectionReuse?: boolean;
  /** F4: LOAD_BALANCER 전용 — 연결 재사용 시, 연결당 평균 요청 수. */
  albRequestsPerConnection?: number;
  /** F5: LOAD_BALANCER 전용 — LCU 계산이 안 돼도 고정 시간당 요금만 합계에 넣을지. */
  albAcceptPartialCost?: boolean;
  /** F4: 프리셋 선택 가능 타입 전용 — 같은 프리셋을 몇 대 쓰는지(용량 계산 + 비용 둘 다에 쓰임). 기본값 1. */
  instanceCount?: number;
  /** 13단계: APP_RUNNER 전용 — App Runner 자체 오토스케일링의 최소 인스턴스 수(min size). */
  appRunnerMinInstanceCount?: number;
  /** 7단계: APP_RUNNER 전용 — FARGATE처럼 AWS가 허용하는 vCPU/메모리 고정 조합 중에서 직접 고른다. */
  appRunnerVcpu?: number;
  /** 7단계: APP_RUNNER 전용 — appRunnerVcpu와 유효한 조합이어야 한다. */
  appRunnerMemoryGb?: number;
  /** 7단계: APP_RUNNER 전용 — 인스턴스당 최대 동시 요청 수. 비워두면 AWS 콘솔 기본값(80)으로 계산한다. */
  appRunnerMaxConcurrency?: number;
  /** 2단계: FARGATE 전용 — 태스크당 vCPU 수. */
  fargateVcpu?: number;
  /** 2단계: FARGATE 전용 — 태스크당 메모리(GB). */
  fargateMemoryGb?: number;
  /** 4단계: FARGATE 전용 — 이 태스크에 퍼블릭 IPv4를 붙였는지. 기본값 false(미사용, 요금 없음). */
  fargatePublicIp?: boolean;
  /** 4단계: FARGATE 전용 — 태스크당 임시 스토리지(GB, 20~200). 비워두면 AWS 기본값(20GB, 무료). */
  fargateEphemeralStorageGb?: number;
  /** 13단계: SQS/Kinesis Data Streams 전용 — 컨슈머가 초당 처리할 수 있는 메시지(레코드) 수. */
  queueConsumerThroughputRps?: number;
  /** 15단계: IAM 전용 — 이 역할이 차단한 리소스 노드 id 목록. 없으면 전체 허용. */
  blockedTargetIds?: string[];
  /** 3단계: NAT_GATEWAY 전용 — 호출(요청+응답 합계) 1건당 평균 처리 바이트(KB). 기본값 5KB(가정). */
  natAvgPayloadKbPerCall?: number;
  /** 3단계: LAMBDA 전용 — 메모리(MB, 128~10,240). 기본값 128MB(AWS 기본값). */
  lambdaMemoryMb?: number;
  /** 3단계: LAMBDA 전용 — 평균 실행 시간(ms). 기본값 200ms(가정). */
  lambdaAvgDurationMs?: number;
  /** 3단계: LAMBDA 전용 — 아키텍처. 기본값 x86_64(가정). */
  lambdaArchitecture?: "x86_64" | "arm64";
  /** 4단계: LAMBDA 전용 — 프로비전해둘 동시성(인스턴스) 수. 비워두거나 0이면 미사용. */
  lambdaProvisionedConcurrency?: number;
  /** 4단계: LAMBDA 전용 — 함수당 임시 스토리지(MB, 512~10,240). 비워두면 AWS 기본값(512MB, 무료). */
  lambdaEphemeralStorageMb?: number;
  /** 5단계: API_GATEWAY 전용 — HTTP API/REST API. 비워두면 기본값(HTTP)으로 계산한다. */
  apiGatewayType?: "HTTP" | "REST";
  /** 9단계: DYNAMODB 전용 — 평균 아이템 크기(KB). 비워두면 기본값(1KB, 가정)으로 계산한다. */
  dynamoDbItemSizeKb?: number;
  /** 9단계: DYNAMODB 전용 — 전체 요청 중 쓰기 비율(%). 비워두면 기본값(20%, 가정)으로 계산한다. */
  dynamoDbWriteRatioPercent?: number;
  /** 9단계: DYNAMODB 전용 — 읽기 일관성 모드. 비워두면 AWS 기본 동작인 EVENTUAL로 계산한다. */
  dynamoDbConsistency?: "EVENTUAL" | "STRONG";
  /** 9단계: DYNAMODB 전용 — 테이블에 저장된 데이터량(GB). 비워두면 스토리지 요금은 0으로 본다. */
  dynamoDbStorageGb?: number;
  /** 10단계: S3 전용 — 스토리지 클래스. 비워두면 기본값(STANDARD)으로 계산한다. */
  s3StorageClass?: "STANDARD" | "STANDARD_IA" | "GLACIER";
  /** 10단계: S3 전용 — 전체 요청 중 PUT/COPY/POST/LIST 비율(%). 비워두면 기본값(10%, 가정)으로 계산한다. */
  s3PutRatioPercent?: number;
  /** 10단계: S3 전용 — 버킷에 저장된 데이터량(GB). 비워두면 스토리지 요금은 0으로 본다. */
  s3StorageGb?: number;
  /** 10단계: SQS 전용 — 큐 종류. 비워두면 기본값(STANDARD)으로 계산한다. */
  sqsQueueType?: "STANDARD" | "FIFO";
  /** 10단계: SQS 전용 — 메시지 1건당 평균 API 요청 수. 비워두면 기본값(3건)으로 계산한다. */
  sqsRequestsPerMessage?: number;
  /** 11단계: WAF 전용 — 과금 대상 규칙 수. 비워두면 기본값(1개)으로 계산한다. */
  wafRuleCount?: number;
  /** 12단계: KINESIS_DATA_STREAMS 전용 — 레코드 1건의 평균 크기(KB). 비워두면 기본값(5KB, 가정)으로 계산한다. */
  kinesisAvgRecordSizeKb?: number;
  /** 13단계: KINESIS_DATA_FIREHOSE 전용 — 레코드 1건의 평균 크기(KB). 비워두면 기본값(5KB, 가정)으로 계산한다. */
  firehoseAvgRecordSizeKb?: number;
  /** 13단계: KINESIS_DATA_FIREHOSE 전용 — 포맷 변환 사용 여부. 기본 꺼짐. */
  firehoseFormatConversionEnabled?: boolean;
  /** 13단계: KINESIS_DATA_FIREHOSE 전용 — 동적 파티셔닝 사용 여부. 기본 꺼짐. */
  firehoseDynamicPartitioningEnabled?: boolean;
  /** 13단계: KINESIS_DATA_FIREHOSE 전용, 동적 파티셔닝 켜졌을 때만 의미 있음 — 파티션 키 개수. */
  firehosePartitionKeyCount?: number;
  /** 13단계: KINESIS_DATA_FIREHOSE 전용, 동적 파티셔닝 켜졌을 때만 의미 있음 — 버퍼 크기(MB). */
  firehoseBufferSizeMb?: number;
  /** 13단계: KINESIS_DATA_FIREHOSE 전용, 동적 파티셔닝 켜졌을 때만 의미 있음 — JQ 파서 사용 여부. */
  firehoseJqParserEnabled?: boolean;
}

export type FlowNode = Node<FlowNodeData, ComponentType>;

export interface FlowEdgeData extends Record<string, unknown> {
  /** 13단계: 보통은 저장 안 하고 매번 추정하는 엣지 종류 — 그 추정이 틀렸을 때만 사용자가 직접 골라 저장한다. */
  trafficKindOverride?: "distribution" | "call" | "replication";
  /** kind가 "distribution"일 때 — 같은 그룹(형제) 안에서의 상대적 가중치. 기본값 1. */
  distributionWeight?: number;
  /** kind가 "call"일 때 — 요청 1건당 이 선을 타는 평균 횟수. 기본값 1. */
  callsPerRequest?: number;
  /** 14단계: IAM↔컴퓨트 노드 연결 전용 — 이 연결에 권한이 부여되어 있는지. 기본값 true. */
  iamPermissionGranted?: boolean;
}

export type FlowEdge = Edge<FlowEdgeData>;

/** 캔버스에서 노드 하나만 선택됐을 때, 우측 패널이 "요소 상세" 보기로 바뀌면서 보여줄 정보. */
export interface SelectedElementConnection {
  edgeId: string;
  nodeId: string;
  label: string;
  /** 연결선에 붙은 라벨(예: "복제")이 있으면 그대로, 없으면 비워둔다. */
  edgeLabel?: string;
  /** 추정(또는 사용자가 직접 고른) 엣지 종류. */
  kind: "distribution" | "call" | "replication";
  /** kind별로 의미 있는 값만 채워진다 — distribution=가중치, call=요청당 횟수, replication=없음(undefined). */
  value?: number;
  /** F6(A2): true면 value가 사용자가 직접 정한 게 아니라 타입 쌍 기본값이다("기본값" 칩 표시용). */
  isDefaultValue?: boolean;
  /** F9(B7): 이 선이 실제로 나르는 RPS(= 상류 RPS × 값) — 입력값만으론 "이게 얼마나 되는지" 안 보여서 추가. */
  resultRps?: number;
  /** F9(B7): kind가 "distribution"일 때만 — 형제 가중치 합 대비 이 선의 비율(%). */
  distributionPercent?: number;
}

export interface SelectedElementInfo {
  id: string;
  type: ComponentType;
  label: string;
  /** 조상 컨테이너들의 이름을 바깥→안쪽 순서로 나열한 것 (예: ["VPC", "Private Subnet", "Multi-AZ"]). */
  breadcrumb: string[];
  /** 이 요소로 들어오는 연결(이 요소가 target인 엣지들). */
  inputs: SelectedElementConnection[];
  /** 이 요소에서 나가는 연결(이 요소가 source인 엣지들). */
  outputs: SelectedElementConnection[];
  /** USER(입구) 노드일 때만 값이 있다 — 평상시 평균 RPS. */
  entryAvgRps?: number;
  /** USER(입구) 노드일 때만 값이 있다 — "피크 때는 평균의 몇 배인가" 배수. */
  entryPeakMultiplier?: number;
  /** F4: USER(입구) 노드일 때만 값이 있다 — CDN/LOAD_BALANCER 비용 계산이 공유하는 평균 응답 크기(KB). */
  entryAvgResponseSizeKb?: number;
  /** F4: 트래픽 전파 엔진이 계산한, 이 노드에 도착하는 RPS(현재 그래프 기준, 토글과 무관하게 항상 계산됨). */
  computedRps?: number;
  /** F4: CDN 노드일 때만 값이 있다 — 캐시 적중률(%). */
  cdnCacheHitRatioPercent?: number;
  /** F4: LOAD_BALANCER 노드일 때만 값이 있다 — 연결 재사용(keep-alive) 여부. */
  albConnectionReuse?: boolean;
  /** F4: LOAD_BALANCER 노드일 때만 값이 있다 — 연결 재사용 시, 연결당 평균 요청 수. */
  albRequestsPerConnection?: number;
  /** F5: LOAD_BALANCER 노드일 때만 값이 있다 — LCU 계산이 안 돼도 고정 요금만 반영하는지. */
  albAcceptPartialCost?: boolean;
  /** 3단계: NAT_GATEWAY 노드일 때만 값이 있다 — 호출당 평균 처리 바이트(KB). */
  natAvgPayloadKbPerCall?: number;
  /** 3단계: LAMBDA 노드일 때만 값이 있다 — 메모리(MB). */
  lambdaMemoryMb?: number;
  /** 3단계: LAMBDA 노드일 때만 값이 있다 — 평균 실행 시간(ms). */
  lambdaAvgDurationMs?: number;
  /** 3단계: LAMBDA 노드일 때만 값이 있다 — 아키텍처. */
  lambdaArchitecture?: "x86_64" | "arm64";
  /** 4단계: LAMBDA 노드일 때만 값이 있다 — 프로비전해둔 동시성(인스턴스) 수. */
  lambdaProvisionedConcurrency?: number;
  /** 4단계: LAMBDA 노드일 때만 값이 있다 — 함수당 임시 스토리지(MB). */
  lambdaEphemeralStorageMb?: number;
  /** 5단계: API_GATEWAY 노드일 때만 값이 있다 — HTTP API/REST API. */
  apiGatewayType?: "HTTP" | "REST";
  /** F4: 프리셋 선택 가능 타입(WEB_SERVER/DB_PRIMARY/DB_REPLICA/CACHE) 노드일 때만 값이 있다. */
  presetCode?: string;
  /** F4: 위와 같은 타입 전용 — 같은 프리셋을 몇 대 쓰는지. */
  instanceCount?: number;
  /** 13단계: APP_RUNNER 노드일 때만 값이 있다 — 최소 인스턴스 수. */
  appRunnerMinInstanceCount?: number;
  /** 7단계: APP_RUNNER 노드일 때만 값이 있다 — 태스크당 vCPU 수. */
  appRunnerVcpu?: number;
  /** 7단계: APP_RUNNER 노드일 때만 값이 있다 — 태스크당 메모리(GB). */
  appRunnerMemoryGb?: number;
  /** 7단계: APP_RUNNER 노드일 때만 값이 있다 — 인스턴스당 최대 동시 요청 수. */
  appRunnerMaxConcurrency?: number;
  /** 2단계: FARGATE 노드일 때만 값이 있다 — 태스크당 vCPU 수. */
  fargateVcpu?: number;
  /** 2단계: FARGATE 노드일 때만 값이 있다 — 태스크당 메모리(GB). */
  fargateMemoryGb?: number;
  /** 4단계: FARGATE 노드일 때만 값이 있다 — 이 태스크에 퍼블릭 IPv4를 붙였는지. */
  fargatePublicIp?: boolean;
  /** 4단계: FARGATE 노드일 때만 값이 있다 — 태스크당 임시 스토리지(GB, 20~200). */
  fargateEphemeralStorageGb?: number;
  /** 13단계: SQS/Kinesis Data Streams 노드일 때만 값이 있다 — 컨슈머 처리 능력(초당 메시지/레코드 수). */
  queueConsumerThroughputRps?: number;
  /** 9단계: DYNAMODB 노드일 때만 값이 있다 — 평균 아이템 크기(KB). */
  dynamoDbItemSizeKb?: number;
  /** 9단계: DYNAMODB 노드일 때만 값이 있다 — 전체 요청 중 쓰기 비율(%). */
  dynamoDbWriteRatioPercent?: number;
  /** 9단계: DYNAMODB 노드일 때만 값이 있다 — 읽기 일관성 모드. */
  dynamoDbConsistency?: "EVENTUAL" | "STRONG";
  /** 9단계: DYNAMODB 노드일 때만 값이 있다 — 테이블에 저장된 데이터량(GB). */
  dynamoDbStorageGb?: number;
  /** 10단계: S3 노드일 때만 값이 있다 — 스토리지 클래스. */
  s3StorageClass?: "STANDARD" | "STANDARD_IA" | "GLACIER";
  /** 10단계: S3 노드일 때만 값이 있다 — 전체 요청 중 PUT/COPY/POST/LIST 비율(%). */
  s3PutRatioPercent?: number;
  /** 10단계: S3 노드일 때만 값이 있다 — 버킷에 저장된 데이터량(GB). */
  s3StorageGb?: number;
  /** 10단계: SQS 노드일 때만 값이 있다 — 큐 종류. */
  sqsQueueType?: "STANDARD" | "FIFO";
  /** 10단계: SQS 노드일 때만 값이 있다 — 메시지 1건당 평균 API 요청 수. */
  sqsRequestsPerMessage?: number;
  /** 11단계: WAF 노드일 때만 값이 있다 — 과금 대상 규칙 수. */
  wafRuleCount?: number;
  /** 12단계: KINESIS_DATA_STREAMS 노드일 때만 값이 있다 — 레코드 1건의 평균 크기(KB). */
  kinesisAvgRecordSizeKb?: number;
  /** 13단계: KINESIS_DATA_FIREHOSE 노드일 때만 값이 있다 — 레코드 1건의 평균 크기(KB). */
  firehoseAvgRecordSizeKb?: number;
  /** 13단계: KINESIS_DATA_FIREHOSE 노드일 때만 값이 있다 — 포맷 변환 사용 여부. */
  firehoseFormatConversionEnabled?: boolean;
  /** 13단계: KINESIS_DATA_FIREHOSE 노드일 때만 값이 있다 — 동적 파티셔닝 사용 여부. */
  firehoseDynamicPartitioningEnabled?: boolean;
  /** 13단계: KINESIS_DATA_FIREHOSE 노드일 때만 값이 있다, 동적 파티셔닝 켜졌을 때만 의미 있음 — 파티션 키 개수. */
  firehosePartitionKeyCount?: number;
  /** 13단계: KINESIS_DATA_FIREHOSE 노드일 때만 값이 있다, 동적 파티셔닝 켜졌을 때만 의미 있음 — 버퍼 크기(MB). */
  firehoseBufferSizeMb?: number;
  /** 13단계: KINESIS_DATA_FIREHOSE 노드일 때만 값이 있다, 동적 파티셔닝 켜졌을 때만 의미 있음 — JQ 파서 사용 여부. */
  firehoseJqParserEnabled?: boolean;
  /**
   * 15단계: 컴퓨트 노드일 때만 값이 있다 — 이 노드와 직접 연결된 IAM 역할들과, 이 노드가 실제로
   * 호출하는 대상(S3/SQS 등) 각각이 그 역할에서 막혀 있는지. 디자인 검토 피드백: 권한의 주체는
   * 역할(IAM) 쪽이라, 여기서는 상태만 읽기 전용으로 보여주고 고치는 건 iamNodeId로 그 역할
   * 노드를 선택해서 하게 한다("역할에서 수정 →").
   */
  iamConnections?: {
    iamNodeId: string;
    iamNodeLabel: string;
    targets: { nodeId: string; label: string; type: ComponentType; blocked: boolean }[];
  }[];
  /**
   * 15단계: IAM 노드일 때만 값이 있다 — 이 역할을 쓰는 서버 목록(참고용, 읽기 전용)과, 이 역할이
   * 영향을 주는 대상(S3/SQS 등) 목록. 차단 여부를 켜고 끄는 편집은 targets 쪽에서만 한다.
   */
  iamRoleInfo?: {
    computeNodes: { nodeId: string; label: string; type: ComponentType }[];
    targets: { nodeId: string; label: string; type: ComponentType; blocked: boolean; edgeIds: string[] }[];
  };
}

/** 저장된 그래프(shared-types)를 React Flow가 다룰 수 있는 노드/엣지 배열로 변환한다. */
export function graphToFlow(graph: ArchitectureGraph): { nodes: FlowNode[]; edges: FlowEdge[] } {
  // 2단계: FARGATE처럼 과거엔 그룹이었다가 나중에 리프로 바뀐 타입 밑에 저장돼 있던 자식이
  // 있으면, 변환하기 전에 먼저 정리한다(containment.ts의 sanitizeStaleGroupChildren 참고).
  const sanitizedGraphNodes = sanitizeStaleGroupChildren(graph.nodes);
  const nodes: FlowNode[] = sanitizedGraphNodes.map((node) => {
    const meta = COMPONENT_META[node.type];
    return {
      id: node.id,
      type: node.type,
      position: node.position,
      ...(node.parentId ? { parentId: node.parentId } : {}),
      data: {
        label: node.data.label,
        presetCode: node.data.presetCode,
        logicalGroupId: node.logicalGroupId,
        zOrderBias: node.zOrderBias,
        fontSize: node.data.fontSize,
        trafficOverrideRps: node.data.trafficOverrideRps,
        entryAvgRps: node.data.entryAvgRps,
        entryPeakMultiplier: node.data.entryPeakMultiplier,
        entryAvgResponseSizeKb: node.data.entryAvgResponseSizeKb,
        cdnCacheHitRatioPercent: node.data.cdnCacheHitRatioPercent,
        albConnectionReuse: node.data.albConnectionReuse,
        albRequestsPerConnection: node.data.albRequestsPerConnection,
        albAcceptPartialCost: node.data.albAcceptPartialCost,
        instanceCount: node.data.instanceCount,
        appRunnerMinInstanceCount: node.data.appRunnerMinInstanceCount,
        appRunnerVcpu: node.data.appRunnerVcpu,
        appRunnerMemoryGb: node.data.appRunnerMemoryGb,
        appRunnerMaxConcurrency: node.data.appRunnerMaxConcurrency,
        fargateVcpu: node.data.fargateVcpu,
        fargateMemoryGb: node.data.fargateMemoryGb,
        fargatePublicIp: node.data.fargatePublicIp,
        fargateEphemeralStorageGb: node.data.fargateEphemeralStorageGb,
        queueConsumerThroughputRps: node.data.queueConsumerThroughputRps,
        blockedTargetIds: node.data.blockedTargetIds,
        natAvgPayloadKbPerCall: node.data.natAvgPayloadKbPerCall,
        lambdaMemoryMb: node.data.lambdaMemoryMb,
        lambdaAvgDurationMs: node.data.lambdaAvgDurationMs,
        lambdaArchitecture: node.data.lambdaArchitecture,
        lambdaProvisionedConcurrency: node.data.lambdaProvisionedConcurrency,
        lambdaEphemeralStorageMb: node.data.lambdaEphemeralStorageMb,
        apiGatewayType: node.data.apiGatewayType,
        dynamoDbItemSizeKb: node.data.dynamoDbItemSizeKb,
        dynamoDbWriteRatioPercent: node.data.dynamoDbWriteRatioPercent,
        dynamoDbConsistency: node.data.dynamoDbConsistency,
        dynamoDbStorageGb: node.data.dynamoDbStorageGb,
        s3StorageClass: node.data.s3StorageClass,
        s3PutRatioPercent: node.data.s3PutRatioPercent,
        s3StorageGb: node.data.s3StorageGb,
        sqsQueueType: node.data.sqsQueueType,
        sqsRequestsPerMessage: node.data.sqsRequestsPerMessage,
        wafRuleCount: node.data.wafRuleCount,
        kinesisAvgRecordSizeKb: node.data.kinesisAvgRecordSizeKb,
        firehoseAvgRecordSizeKb: node.data.firehoseAvgRecordSizeKb,
        firehoseFormatConversionEnabled: node.data.firehoseFormatConversionEnabled,
        firehoseDynamicPartitioningEnabled: node.data.firehoseDynamicPartitioningEnabled,
        firehosePartitionKeyCount: node.data.firehosePartitionKeyCount,
        firehoseBufferSizeMb: node.data.firehoseBufferSizeMb,
        firehoseJqParserEnabled: node.data.firehoseJqParserEnabled,
      },
      // 저장된 크기가 있으면(중첩 배치·리사이즈로 부모보다 작게 만든 그룹/리프 등) 그걸 그대로 쓰고,
      // 없을 때만(옛 데이터, 최초 생성 등) 기본 크기로 어림잡는다. 논리적 그룹(Target Group/ASG)은
      // 멤버 위치를 보고 매번 다시 계산되는(derivation effect) 전용 로직이 있어서 여기서 손대지 않는다.
      ...(meta.isGroup
        ? { width: node.width ?? DEFAULT_GROUP_WIDTH, height: node.height ?? DEFAULT_GROUP_HEIGHT }
        : LOGICAL_GROUP_TYPE_SET.has(node.type)
          ? { ...(node.width !== undefined ? { width: node.width } : {}), ...(node.height !== undefined ? { height: node.height } : {}) }
          : {
              width: node.width ?? meta.defaultSize?.width ?? DEFAULT_LEAF_WIDTH,
              height: node.height ?? meta.defaultSize?.height ?? DEFAULT_LEAF_HEIGHT,
            }),
    };
  });
  const edges: FlowEdge[] = graph.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    ...(edge.label ? { label: edge.label } : {}),
    data: {
      trafficKindOverride: edge.trafficKindOverride,
      distributionWeight: edge.distributionWeight,
      callsPerRequest: edge.callsPerRequest,
      iamPermissionGranted: edge.iamPermissionGranted,
    },
  }));
  // 12단계: React Flow는 부모 노드가 배열에서 자식보다 앞에 있어야 절대좌표를 올바르게 계산한다.
  // 예전에 이 순서가 깨진 채로 저장된 그래프(또는 그 사이에 생긴 버그로 깨진 그래프)를 불러와도
  // 화면이 멀쩡하게 보이도록, 불러올 때마다 순서를 다시 보장한다.
  return { nodes: sortParentsBeforeChildren(nodes), edges };
}

/**
 * 캔버스 상태(React Flow)를 저장용 그래프(shared-types)로 되돌린다.
 * React Flow 전용 필드(selected 등)는 걷어내지만, width/height는 그룹을 중첩하거나 리사이즈한
 * 결과를 다음에 불러왔을 때도 유지해야 해서 값이 있으면 그대로 저장한다.
 */
export function flowToGraph(nodes: FlowNode[], edges: FlowEdge[]): ArchitectureGraph {
  const graphNodes: GraphNode[] = nodes.map((node) => ({
    id: node.id,
    type: node.type ?? "WEB_SERVER",
    position: node.position,
    ...(node.parentId ? { parentId: node.parentId } : {}),
    ...(node.width !== undefined ? { width: node.width } : {}),
    ...(node.height !== undefined ? { height: node.height } : {}),
    ...(node.data.logicalGroupId ? { logicalGroupId: node.data.logicalGroupId } : {}),
    ...(node.data.zOrderBias ? { zOrderBias: node.data.zOrderBias } : {}),
    data: {
      label: node.data.label,
      ...(node.data.presetCode ? { presetCode: node.data.presetCode } : {}),
      ...(node.data.fontSize ? { fontSize: node.data.fontSize } : {}),
      ...(node.data.trafficOverrideRps != null ? { trafficOverrideRps: node.data.trafficOverrideRps } : {}),
      ...(node.data.entryAvgRps != null ? { entryAvgRps: node.data.entryAvgRps } : {}),
      ...(node.data.entryPeakMultiplier != null ? { entryPeakMultiplier: node.data.entryPeakMultiplier } : {}),
      ...(node.data.entryAvgResponseSizeKb != null ? { entryAvgResponseSizeKb: node.data.entryAvgResponseSizeKb } : {}),
      ...(node.data.cdnCacheHitRatioPercent != null ? { cdnCacheHitRatioPercent: node.data.cdnCacheHitRatioPercent } : {}),
      ...(node.data.albConnectionReuse != null ? { albConnectionReuse: node.data.albConnectionReuse } : {}),
      ...(node.data.albRequestsPerConnection != null ? { albRequestsPerConnection: node.data.albRequestsPerConnection } : {}),
      ...(node.data.albAcceptPartialCost != null ? { albAcceptPartialCost: node.data.albAcceptPartialCost } : {}),
      ...(node.data.instanceCount != null ? { instanceCount: node.data.instanceCount } : {}),
      ...(node.data.appRunnerMinInstanceCount != null ? { appRunnerMinInstanceCount: node.data.appRunnerMinInstanceCount } : {}),
      ...(node.data.appRunnerVcpu != null ? { appRunnerVcpu: node.data.appRunnerVcpu } : {}),
      ...(node.data.appRunnerMemoryGb != null ? { appRunnerMemoryGb: node.data.appRunnerMemoryGb } : {}),
      ...(node.data.appRunnerMaxConcurrency != null ? { appRunnerMaxConcurrency: node.data.appRunnerMaxConcurrency } : {}),
      ...(node.data.fargateVcpu != null ? { fargateVcpu: node.data.fargateVcpu } : {}),
      ...(node.data.fargateMemoryGb != null ? { fargateMemoryGb: node.data.fargateMemoryGb } : {}),
      ...(node.data.fargatePublicIp != null ? { fargatePublicIp: node.data.fargatePublicIp } : {}),
      ...(node.data.fargateEphemeralStorageGb != null ? { fargateEphemeralStorageGb: node.data.fargateEphemeralStorageGb } : {}),
      ...(node.data.queueConsumerThroughputRps != null ? { queueConsumerThroughputRps: node.data.queueConsumerThroughputRps } : {}),
      ...(node.data.blockedTargetIds && node.data.blockedTargetIds.length > 0 ? { blockedTargetIds: node.data.blockedTargetIds } : {}),
      ...(node.data.natAvgPayloadKbPerCall != null ? { natAvgPayloadKbPerCall: node.data.natAvgPayloadKbPerCall } : {}),
      ...(node.data.lambdaMemoryMb != null ? { lambdaMemoryMb: node.data.lambdaMemoryMb } : {}),
      ...(node.data.lambdaAvgDurationMs != null ? { lambdaAvgDurationMs: node.data.lambdaAvgDurationMs } : {}),
      ...(node.data.lambdaArchitecture ? { lambdaArchitecture: node.data.lambdaArchitecture } : {}),
      ...(node.data.lambdaProvisionedConcurrency != null ? { lambdaProvisionedConcurrency: node.data.lambdaProvisionedConcurrency } : {}),
      ...(node.data.lambdaEphemeralStorageMb != null ? { lambdaEphemeralStorageMb: node.data.lambdaEphemeralStorageMb } : {}),
      ...(node.data.apiGatewayType ? { apiGatewayType: node.data.apiGatewayType } : {}),
      ...(node.data.dynamoDbItemSizeKb != null ? { dynamoDbItemSizeKb: node.data.dynamoDbItemSizeKb } : {}),
      ...(node.data.dynamoDbWriteRatioPercent != null ? { dynamoDbWriteRatioPercent: node.data.dynamoDbWriteRatioPercent } : {}),
      ...(node.data.dynamoDbConsistency ? { dynamoDbConsistency: node.data.dynamoDbConsistency } : {}),
      ...(node.data.dynamoDbStorageGb != null ? { dynamoDbStorageGb: node.data.dynamoDbStorageGb } : {}),
      ...(node.data.s3StorageClass ? { s3StorageClass: node.data.s3StorageClass } : {}),
      ...(node.data.s3PutRatioPercent != null ? { s3PutRatioPercent: node.data.s3PutRatioPercent } : {}),
      ...(node.data.s3StorageGb != null ? { s3StorageGb: node.data.s3StorageGb } : {}),
      ...(node.data.sqsQueueType ? { sqsQueueType: node.data.sqsQueueType } : {}),
      ...(node.data.sqsRequestsPerMessage != null ? { sqsRequestsPerMessage: node.data.sqsRequestsPerMessage } : {}),
      ...(node.data.wafRuleCount != null ? { wafRuleCount: node.data.wafRuleCount } : {}),
      ...(node.data.kinesisAvgRecordSizeKb != null ? { kinesisAvgRecordSizeKb: node.data.kinesisAvgRecordSizeKb } : {}),
      ...(node.data.firehoseAvgRecordSizeKb != null ? { firehoseAvgRecordSizeKb: node.data.firehoseAvgRecordSizeKb } : {}),
      ...(node.data.firehoseFormatConversionEnabled != null
        ? { firehoseFormatConversionEnabled: node.data.firehoseFormatConversionEnabled }
        : {}),
      ...(node.data.firehoseDynamicPartitioningEnabled != null
        ? { firehoseDynamicPartitioningEnabled: node.data.firehoseDynamicPartitioningEnabled }
        : {}),
      ...(node.data.firehosePartitionKeyCount != null
        ? { firehosePartitionKeyCount: node.data.firehosePartitionKeyCount }
        : {}),
      ...(node.data.firehoseBufferSizeMb != null ? { firehoseBufferSizeMb: node.data.firehoseBufferSizeMb } : {}),
      ...(node.data.firehoseJqParserEnabled != null
        ? { firehoseJqParserEnabled: node.data.firehoseJqParserEnabled }
        : {}),
    },
  }));
  const graphEdges: GraphEdge[] = edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    ...(typeof edge.label === "string" && edge.label ? { label: edge.label } : {}),
    ...(edge.data?.trafficKindOverride ? { trafficKindOverride: edge.data.trafficKindOverride } : {}),
    ...(edge.data?.distributionWeight != null ? { distributionWeight: edge.data.distributionWeight } : {}),
    ...(edge.data?.callsPerRequest != null ? { callsPerRequest: edge.data.callsPerRequest } : {}),
    ...(edge.data?.iamPermissionGranted != null ? { iamPermissionGranted: edge.data.iamPermissionGranted } : {}),
  }));
  return { nodes: graphNodes, edges: graphEdges };
}
