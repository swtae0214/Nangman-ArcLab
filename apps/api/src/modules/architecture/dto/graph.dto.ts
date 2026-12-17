import { COMPONENT_TYPES, type ComponentType } from '@nangman/shared-types';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';

const TEXT_BOX_FONT_SIZES = ['sm', 'md', 'lg'] as const;
const TRAFFIC_EDGE_KINDS = ['distribution', 'call', 'replication'] as const;
const LAMBDA_ARCHITECTURES = ['x86_64', 'arm64'] as const;
const API_GATEWAY_TYPES = ['HTTP', 'REST'] as const;
const DYNAMODB_CONSISTENCY_MODES = ['EVENTUAL', 'STRONG'] as const;
const S3_STORAGE_CLASSES = ['STANDARD', 'STANDARD_IA', 'GLACIER'] as const;
const SQS_QUEUE_TYPES = ['STANDARD', 'FIFO'] as const;

export class PositionDto {
  @IsNumber()
  x!: number;

  @IsNumber()
  y!: number;
}

export class NodeDataDto {
  @IsString()
  // 11단계: TEXT_BOX(자유 텍스트 주석)는 리소스 이름보다 긴 메모를 담을 수 있어야 해서 넉넉하게 늘렸다.
  @MaxLength(500)
  label!: string;

  @IsOptional()
  @IsString()
  presetCode?: string;

  @IsOptional()
  @IsIn(TEXT_BOX_FONT_SIZES)
  fontSize?: (typeof TEXT_BOX_FONT_SIZES)[number];

  // 13단계: 트래픽 전파 — 이 노드를 "윗단과 끊어진 별도 입구"로 취급하는 직접 지정 RPS.
  @IsOptional()
  @IsNumber()
  trafficOverrideRps?: number;

  // 13단계: USER(입구) 노드 전용 — 평상시 평균 RPS / 피크 배수.
  @IsOptional()
  @IsNumber()
  entryAvgRps?: number;

  @IsOptional()
  @IsNumber()
  entryPeakMultiplier?: number;

  // F4: USER(입구) 노드 전용 — CDN/LOAD_BALANCER 사용량 기반 비용 계산이 공통으로 쓰는 평균 응답 크기(KB).
  @IsOptional()
  @IsNumber()
  entryAvgResponseSizeKb?: number;

  // F4: CDN(CloudFront) 전용 — 캐시 적중률(%).
  @IsOptional()
  @IsNumber()
  cdnCacheHitRatioPercent?: number;

  // F4: LOAD_BALANCER(ALB) 전용 — 연결 재사용(keep-alive) 여부 / 연결당 평균 요청 수.
  @IsOptional()
  @IsBoolean()
  albConnectionReuse?: boolean;

  @IsOptional()
  @IsNumber()
  albRequestsPerConnection?: number;

  // F5: LOAD_BALANCER(ALB) 전용 — LCU 계산이 안 돼도 고정 시간당 요금만 합계에 넣을지.
  @IsOptional()
  @IsBoolean()
  albAcceptPartialCost?: boolean;

  // F4: 프리셋 선택 가능 타입 전용 — 같은 프리셋을 몇 대 쓰는지(용량 계산 + 비용 둘 다에 쓰임).
  // 2단계 후속: M/M/c의 c와 ASG-001/FARGATE-001의 유효 개수가 정수를 전제로 하므로(normalizeInstanceCount
  // 참고), 저장 시점에 정수·1 이상만 받는다 — 저장본 감사 결과 이 필드를 쓰는 기존 데이터가 전부
  // 비어있어서(2026-12-09 확인) 강화해도 기존 저장본이 거부될 일이 없다.
  @IsOptional()
  @IsInt()
  @Min(1)
  instanceCount?: number;

  // 13단계: APP_RUNNER 전용 — App Runner 자체 오토스케일링 설정의 최소 인스턴스 수(min size).
  @IsOptional()
  @IsNumber()
  appRunnerMinInstanceCount?: number;

  // 13단계: SQS/Kinesis Data Streams 전용 — 컨슈머가 초당 처리할 수 있는 메시지(레코드) 수.
  @IsOptional()
  @IsNumber()
  queueConsumerThroughputRps?: number;

  // 2단계: FARGATE 전용 — 태스크당 vCPU 수 / 메모리(GB).
  @IsOptional()
  @IsNumber()
  fargateVcpu?: number;

  @IsOptional()
  @IsNumber()
  fargateMemoryGb?: number;

  // 4단계: FARGATE 전용 — 퍼블릭 IPv4 사용 여부 / 태스크당 임시 스토리지(GB).
  @IsOptional()
  @IsBoolean()
  fargatePublicIp?: boolean;

  @IsOptional()
  @IsNumber()
  fargateEphemeralStorageGb?: number;

  // 3단계: NAT_GATEWAY 전용 — 호출(요청+응답 합계) 1건당 평균 처리 바이트(KB).
  @IsOptional()
  @IsNumber()
  natAvgPayloadKbPerCall?: number;

  // 3단계: LAMBDA 전용 — 메모리(MB, AWS가 허용하는 128~10,240 범위의 정수만).
  @IsOptional()
  @IsInt()
  @Min(128)
  @Max(10_240)
  lambdaMemoryMb?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  lambdaAvgDurationMs?: number;

  @IsOptional()
  @IsIn(LAMBDA_ARCHITECTURES)
  lambdaArchitecture?: (typeof LAMBDA_ARCHITECTURES)[number];

  // 4단계: LAMBDA 전용 — 프로비전해둘 동시성(인스턴스) 수 / 함수당 임시 스토리지(MB, 512~10,240).
  @IsOptional()
  @IsNumber()
  @Min(0)
  lambdaProvisionedConcurrency?: number;

  @IsOptional()
  @IsInt()
  @Min(512)
  @Max(10_240)
  lambdaEphemeralStorageMb?: number;

  // 5단계: API_GATEWAY 전용 — HTTP API/REST API. 이 필드가 DTO에 없었던 탓에(2026-12-16 발견)
  // 사용자가 직접 골라 저장하면 whitelist 검증에 걸려 저장 자체가 실패하고 있었다 — 9단계에서 같이 수정.
  @IsOptional()
  @IsIn(API_GATEWAY_TYPES)
  apiGatewayType?: (typeof API_GATEWAY_TYPES)[number];

  // 7단계: APP_RUNNER 전용 — vCPU/메모리/동시성. 위와 같은 이유로 9단계에서 같이 수정.
  @IsOptional()
  @IsNumber()
  appRunnerVcpu?: number;

  @IsOptional()
  @IsNumber()
  appRunnerMemoryGb?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  appRunnerMaxConcurrency?: number;

  // 15단계: IAM 전용 — 이 역할이 차단한 리소스 노드 id 목록. 위와 같은 이유로 9단계에서 같이 수정.
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  blockedTargetIds?: string[];

  // 9단계: DYNAMODB(On-Demand) 전용 — 아이템 크기(KB)·쓰기 비율(%)·읽기 일관성·저장 데이터량(GB).
  @IsOptional()
  @IsNumber()
  dynamoDbItemSizeKb?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  dynamoDbWriteRatioPercent?: number;

  @IsOptional()
  @IsIn(DYNAMODB_CONSISTENCY_MODES)
  dynamoDbConsistency?: (typeof DYNAMODB_CONSISTENCY_MODES)[number];

  @IsOptional()
  @IsNumber()
  @Min(0)
  dynamoDbStorageGb?: number;

  // 10단계: S3 전용 — 스토리지 클래스·PUT/COPY/POST/LIST 비율(%)·저장 데이터량(GB).
  @IsOptional()
  @IsIn(S3_STORAGE_CLASSES)
  s3StorageClass?: (typeof S3_STORAGE_CLASSES)[number];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  s3PutRatioPercent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  s3StorageGb?: number;

  // 10단계: SQS 전용 — 큐 종류·메시지 1건당 평균 API 요청 수.
  @IsOptional()
  @IsIn(SQS_QUEUE_TYPES)
  sqsQueueType?: (typeof SQS_QUEUE_TYPES)[number];

  @IsOptional()
  @IsNumber()
  @Min(0)
  sqsRequestsPerMessage?: number;

  // 11단계: WAF 전용 — 과금 대상 규칙 수(커스텀 규칙 + 관리형 규칙 그룹 합계).
  @IsOptional()
  @IsNumber()
  @Min(0)
  wafRuleCount?: number;

  // 12단계: Kinesis Data Streams 전용 — 레코드 1건의 평균 크기(KB).
  @IsOptional()
  @IsNumber()
  @Min(0)
  kinesisAvgRecordSizeKb?: number;

  // 13단계: Kinesis Data Firehose 전용 — 레코드 1건의 평균 크기(KB).
  @IsOptional()
  @IsNumber()
  @Min(0)
  firehoseAvgRecordSizeKb?: number;

  // 13단계: Kinesis Data Firehose 전용 — 포맷 변환 사용 여부.
  @IsOptional()
  @IsBoolean()
  firehoseFormatConversionEnabled?: boolean;

  // 13단계: Kinesis Data Firehose 전용 — 동적 파티셔닝 사용 여부.
  @IsOptional()
  @IsBoolean()
  firehoseDynamicPartitioningEnabled?: boolean;

  // 13단계: Kinesis Data Firehose 전용 — 동시에 쓰이는 파티션 키 개수.
  @IsOptional()
  @IsNumber()
  @Min(0)
  firehosePartitionKeyCount?: number;

  // 13단계: Kinesis Data Firehose 전용 — 버퍼 크기(MB).
  @IsOptional()
  @IsNumber()
  @Min(1)
  firehoseBufferSizeMb?: number;

  // 13단계: Kinesis Data Firehose 전용 — JQ 파서 사용 여부.
  @IsOptional()
  @IsBoolean()
  firehoseJqParserEnabled?: boolean;
}

export class GraphNodeDto {
  @IsString()
  id!: string;

  @IsIn(COMPONENT_TYPES)
  type!: ComponentType;

  @ValidateNested()
  @Type(() => PositionDto)
  position!: PositionDto;

  @IsOptional()
  @IsString()
  parentId?: string;

  @IsOptional()
  @IsNumber()
  width?: number;

  @IsOptional()
  @IsNumber()
  height?: number;

  @IsOptional()
  @IsString()
  logicalGroupId?: string;

  @IsOptional()
  @IsNumber()
  zOrderBias?: number;

  @ValidateNested()
  @Type(() => NodeDataDto)
  data!: NodeDataDto;
}

export class GraphEdgeDto {
  @IsString()
  id!: string;

  @IsString()
  source!: string;

  @IsString()
  target!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  label?: string;

  // 13단계: 엣지 종류는 보통 저장하지 않고 매번 추정한다 — 그 추정이 틀렸을 때만 사용자가 직접 골라 저장한다.
  @IsOptional()
  @IsIn(TRAFFIC_EDGE_KINDS)
  trafficKindOverride?: (typeof TRAFFIC_EDGE_KINDS)[number];

  @IsOptional()
  @IsNumber()
  distributionWeight?: number;

  @IsOptional()
  @IsNumber()
  callsPerRequest?: number;

  // 14단계: IAM↔컴퓨트 노드 연결 전용 — 이 연결에 실제로 권한이 부여되어 있는지.
  @IsOptional()
  @IsBoolean()
  iamPermissionGranted?: boolean;
}

export class ArchitectureGraphDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GraphNodeDto)
  nodes!: GraphNodeDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GraphEdgeDto)
  edges!: GraphEdgeDto[];
}
