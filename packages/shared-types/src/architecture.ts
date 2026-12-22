/**
 * apps/web(React Flow)와 apps/api(NestJS) 양쪽이 공유하는 아키텍처 그래프 타입.
 * 백엔드는 class-validator DTO로, 프론트는 이 타입 + zod로 각자 검증하되
 * "필드 이름과 모양"만 이 파일을 기준으로 맞춘다 (검증 로직 자체는 공유하지 않음).
 */

import type { RuleSeverity } from './validation.js';

/**
 * 배열로 먼저 정의하는 이유: class-validator의 @IsIn()이 실행 시점에 검사할
 * 실제 값 목록을 필요로 하기 때문. TS의 union 타입만으로는 런타임 검증이 불가능해서,
 * "값 목록"을 유일한 원천으로 두고 타입은 여기서 파생시킨다.
 */
export const COMPONENT_TYPES = [
  // 핵심 인프라 — 2/3단계 정적 검증·시뮬레이션 엔진이 계산에 사용하는 컴포넌트
  // 11단계: 사용자(User)는 트래픽의 시작점을 표시하는 용도라 계산 대상은 아니지만(isSimulated:
  // false), 파이프라인을 그릴 때 "어디서부터 흐르는지" 보여주는 게 유용하다는 피드백으로 추가.
  'USER',
  'LOAD_BALANCER',
  'WEB_SERVER',
  'DB_PRIMARY',
  'DB_REPLICA',
  'CACHE',
  'CDN',
  'AUTO_SCALING_GROUP',
  'MULTI_AZ_GROUP',
  'MULTI_REGION_GROUP',
  /** AWS 의미 없이 그냥 "여러 개를 하나로 묶기"만 하는 범용 그룹 (워드/파워포인트의 개체 묶기와 동일) */
  'GENERIC_GROUP',
  // 네트워킹 — 시각적 컴포넌트 (검증/시뮬레이션 엔진은 아직 이 타입들을 계산에 포함하지 않음)
  'VPN_GATEWAY',
  'DIRECT_CONNECT',
  'TRANSIT_GATEWAY',
  'NAT_GATEWAY',
  'INTERNET_GATEWAY',
  // 엣지/보안 — 시각적 컴포넌트
  'WAF',
  'SHIELD',
  'API_GATEWAY',
  'ROUTE53',
  // 컴퓨트/메시징 확장 — 시각적 컴포넌트
  'LAMBDA',
  'SQS',
  'SNS',
  'S3',
  // 9단계: Region>AZ>VPC>Subnet처럼 겹쳐서 그리는 경계 상자 — 전부 시각적 컴포넌트(그룹)
  'REGION',
  'AWS_CLOUD',
  'VPC',
  'PUBLIC_SUBNET',
  'PRIVATE_SUBNET',
  'AVAILABILITY_ZONE',
  'CORPORATE_DATACENTER',
  // 9단계: IoT/스트리밍, CI/CD 파이프라인류 참고 아키텍처에 나온 서비스 — 시각적 컴포넌트
  'IOT_CORE',
  'KINESIS_DATA_STREAMS',
  'KINESIS_DATA_FIREHOSE',
  'AURORA',
  /**
   * 13단계: DB-002(읽기 확장용 복제본 존재 여부)를 Aurora까지 확장하기 위한 전용 타입 — Aurora는
   * 실제로 "Aurora Replica"(최대 15개, 같은 클러스터 스토리지를 공유하는 읽기 전용 인스턴스)를
   * 지원하고, AWS가 이걸 읽기 확장 용도로 명시하기 때문에 RDS Replica와 같은 질문이 성립한다.
   * DynamoDB(Global Tables=리전 간 복제, 읽기 확장용 아님)/Redshift(Concurrency Scaling=자동
   * 임시 용량, 사용자가 만드는 복제본 아님)는 같은 질문이 성립하지 않아 DB-002 대상에서 뺐다.
   */
  'AURORA_REPLICA',
  'COGNITO',
  'DOCUMENT_DB',
  // 13단계: Aurora와 같은 이유로 DocumentDB도 읽기 확장용 복제 인스턴스(최대 15개)를 지원한다.
  'DOCUMENT_DB_REPLICA',
  'CODEPIPELINE',
  'CODEBUILD',
  'CLOUDFORMATION',
  'CLOUDWATCH',
  'PARAMETER_STORE',
  // 10단계: reel-gen류 서버리스/컨테이너 파이프라인 아키텍처에 나온 서비스.
  'FARGATE',
  'ECR',
  'SECRETS_MANAGER',
  /**
   * 9단계: Target Group처럼 "물리적으로 다른 컨테이너(서브넷 등)에 속한 노드들을 경계를 가로질러
   * 하나로 묶어 보여주는" 논리적 그룹. REGION/VPC/Subnet 같은 물리적 그룹(parentId로 실제 소속을
   * 바꿈)과 달리, 멤버 노드의 parentId는 그대로 두고 data.logicalGroupId만 표시로 붙인다.
   */
  'TARGET_GROUP',
  /**
   * 13단계: Fargate 전용 FARGATE-001(이중화) 규칙을 위한 논리적 그룹 — 실제 AWS에서 Fargate
   * 컨테이너(태스크)의 이중화는 EC2 Auto Scaling Group이 아니라 ECS 서비스의 "원하는 태스크 수"로
   * 이뤄지기 때문에, AUTO_SCALING_GROUP을 재사용하지 않고 별도 타입으로 둔다.
   */
  'ECS_SERVICE',
  // 12단계: "3-Tier 위주라 EKS, SageMaker 같은 리소스가 없다"는 피드백으로 추가한 컨테이너/AI·ML 서비스.
  'EKS',
  'SAGEMAKER',
  // 12단계: 같은 피드백에 이어 "실무에서 자주 쓰는 핵심 서비스 위주로 더 추가해달라"는 요청으로
  // 보강한 서비스들. 전체 공식 아이콘(800개+) 중 아키텍처 다이어그램에서 흔히 등장하는 것만 추렸다.
  'ECS',
  'BEDROCK',
  'REKOGNITION',
  'COMPREHEND',
  'APP_RUNNER',
  'DYNAMODB',
  'REDSHIFT',
  'OPENSEARCH',
  'GLUE',
  'ATHENA',
  'EMR',
  'STEP_FUNCTIONS',
  'EVENTBRIDGE',
  'APPSYNC',
  'ELASTIC_BEANSTALK',
  'SES',
  'IAM',
  'KMS',
  'CLOUDTRAIL',
  'GLOBAL_ACCELERATOR',
  'CODEDEPLOY',
  'CODECOMMIT',
  'XRAY',
  /** 11단계: 리소스에 안 걸린 자유 텍스트 — 다이어그램에 제목/설명을 달 때 쓰는 순수 주석용 노드. */
  'TEXT_BOX',
] as const;

export type ComponentType = (typeof COMPONENT_TYPES)[number];

export interface GraphNode {
  id: string;
  type: ComponentType;
  position: { x: number; y: number };
  /** 이 노드가 속한 그룹(ASG/Multi-AZ 등) 노드의 id. 최상위 노드는 undefined. */
  parentId?: string;
  /** 9단계: 그룹 노드를 중첩하거나 사용자가 직접 리사이즈했을 때의 크기. 리프 노드는 보통 안 씀. */
  width?: number;
  height?: number;
  /**
   * 9단계: 이 노드가 속한 논리적 그룹(TARGET_GROUP)의 id. parentId(물리적 소속)와는 별개다 —
   * 예를 들어 Public Subnet 1의 웹 서버와 Public Subnet 2의 웹 서버가 서로 다른 parentId를
   * 가지면서도 같은 logicalGroupId를 공유해, 하나의 Target Group으로 함께 표시될 수 있다.
   */
  logicalGroupId?: string;
  /**
   * 10단계: 같은 z-index 등급(같은 깊이의 물리 컨테이너끼리, 혹은 리프 노드끼리) 안에서 어떤 걸
   * 위로 둘지 사용자가 직접 정하는 보정값. "앞으로 가져오기/뒤로 보내기" 버튼으로 ±1씩 바뀐다.
   */
  zOrderBias?: number;
  data: {
    label: string;
    /** component_presets 카탈로그의 code (예: "ec2-t3-medium") */
    presetCode?: string;
    /** 11단계: TEXT_BOX 전용 — 글자 크기. 다른 타입은 항상 비워둔다. */
    fontSize?: 'sm' | 'md' | 'lg';
    /**
     * 트래픽 전파 — 이 노드를 "윗단과 끊어진 별도 입구"로 취급하고, 들어오는 요청선이 있어도
     * 그 합과 비교해 경고만 띄울 뿐 이 값을 그대로 쓴다. 지우면 다시 윗단 계산을 따른다.
     */
    trafficOverrideRps?: number;
    /** USER(입구) 노드 전용 — 평상시 평균 RPS. 입구가 아닌 노드는 항상 비워둔다. */
    entryAvgRps?: number;
    /** USER(입구) 노드 전용 — "피크 때는 평상시의 몇 배인가" 배수. 기본값은 1(배수 없음). */
    entryPeakMultiplier?: number;
    /**
     * USER(입구) 노드 전용 — 평균 응답 크기(KB). CDN의 "월 전송량", LOAD_BALANCER의 LCU 처리
     * 데이터 차원처럼, 전체 트래픽에 공통으로 적용되는 가정이라 입구 하나에만 저장해 재사용한다.
     */
    entryAvgResponseSizeKb?: number;
    /** CDN(CloudFront) 전용 — 캐시 적중률(%). 이 비율만큼은 origin(뒷단)으로 전파되지 않는다. */
    cdnCacheHitRatioPercent?: number;
    /** LOAD_BALANCER(ALB) 전용 — 연결을 재사용(keep-alive)하는지. 기본값은 true로 간주한다. */
    albConnectionReuse?: boolean;
    /** LOAD_BALANCER(ALB) 전용 — albConnectionReuse가 true일 때, 연결 하나당 평균 요청 수. */
    albRequestsPerConnection?: number;
    /**
     * F5: LOAD_BALANCER(ALB) 전용 — 연결당 평균 요청 수가 없어서 LCU를 계산할 수 없을 때도,
     * ALB 고정 시간당 요금만이라도 비용 합계에 넣을지. 켜져 있어도 합계는 "하한값"으로 표시된다.
     */
    albAcceptPartialCost?: boolean;
    /**
     * F4: 프리셋을 고를 수 있는 타입(WEB_SERVER/DB_PRIMARY/DB_REPLICA/CACHE/1단계 A1 타입들) 전용 —
     * 같은 프리셋을 몇 대 쓰는지. 용량 계산(M/M/c의 c)과 월 비용(프리셋 단가 × 이 값) 둘 다에 쓰인다.
     * 2단계: FARGATE 전용으로는 "태스크 수"라는 의미로 재사용한다(프리셋이 아니라 vCPU/메모리
     * 조합 단가 × 이 값). 기본값 1.
     */
    instanceCount?: number;
    /**
     * 2단계: FARGATE 전용 — 이 태스크에 할당한 vCPU 수. AWS Fargate가 허용하는 고정 조합
     * (0.25/0.5/1/2/4/8/16 vCPU, 각각 정해진 메모리 범위)만 유효하다
     * (usage-based-cost.ts의 FARGATE_VALID_COMBOS 참고).
     */
    fargateVcpu?: number;
    /** 2단계: FARGATE 전용 — 이 태스크에 할당한 메모리(GB). fargateVcpu와 유효한 조합이어야 한다. */
    fargateMemoryGb?: number;
    /** 4단계: FARGATE 전용 — 이 태스크에 퍼블릭 IPv4를 붙였는지. 기본값 false(미사용, 요금 없음). */
    fargatePublicIp?: boolean;
    /** 4단계: FARGATE 전용 — 태스크당 임시 스토리지(GB, 20~200). 비워두면 AWS 기본값(20GB, 무료). */
    fargateEphemeralStorageGb?: number;
    /**
     * 13단계: APP_RUNNER 전용 — App Runner 자체 오토스케일링 설정의 최소 인스턴스 수(min size).
     * ECS/Elastic Beanstalk처럼 "인스턴스 노드를 여러 개 그려서 ASG로 묶는" 방식이 아니라, App
     * Runner는 서비스 하나당 박스 하나만 그리고 이 숫자로 최소 용량을 나타낸다(실제 AWS 콘솔의
     * min size 설정과 같은 구조). APPRUNNER-001(이중화) 규칙이 이 값으로 최소 2 이상인지 본다.
     */
    appRunnerMinInstanceCount?: number;
    /** 7단계: APP_RUNNER 전용 — Fargate처럼 AWS가 허용하는 vCPU/메모리 고정 조합 중에서 직접 고른다(usage-based-cost.ts의 APP_RUNNER_VALID_COMBOS 참고). */
    appRunnerVcpu?: number;
    /** 7단계: APP_RUNNER 전용 — appRunnerVcpu와 유효한 조합이어야 한다. */
    appRunnerMemoryGb?: number;
    /**
     * 7단계: APP_RUNNER 전용 — 인스턴스 하나가 동시에 처리할 수 있는 최대 요청 수. 비워두면 AWS
     * 콘솔이 새 서비스에 기본으로 적용하는 값(80)으로 계산한다(usage-based-cost.ts의
     * DEFAULT_APP_RUNNER_MAX_CONCURRENCY 참고) — 성우 결정(2026-12-16): 기본값은 80이지만 사용자가
     * 직접 바꿀 수 있게 한다.
     */
    appRunnerMaxConcurrency?: number;
    /**
     * 13단계: SQS/Kinesis Data Streams 전용 — 이 큐/스트림을 읽어가는 컨슈머가 초당 처리할 수
     * 있는 메시지(레코드) 수. QUEUE-001 규칙이 트래픽 전파 엔진이 계산한 유입 RPS와 이 값을
     * 비교해서, 유입이 더 빠르면(컨슈머가 못 따라가면) 적체 위험을 경고한다. 값을 안 정했으면
     * 비교할 기준이 없어서 그 노드는 판정에서 빠진다(기본값으로 추정하지 않는다).
     */
    queueConsumerThroughputRps?: number;
    /**
     * 15단계: IAM 노드 전용 — 이 역할이 차단한 리소스 노드(S3/DynamoDB/SQS/SNS 등)의 id 목록.
     * 목록에 없으면 허용(기본값)으로 본다. 권한은 역할(이 노드)이 유일한 출처라, 같은 역할을 쓰는
     * 서버는 항상 같은 판정을 받는다(서버별로 값이 달라지지 않는다). 편집은 IAM 노드 패널의
     * "영향받는 대상" 목록에서만 한다(IamInspectorSection.tsx).
     *
     * 14단계의 edge.iamPermissionGranted(IAM↔서버 선의 boolean)는 이 구조로 대체되었다 — 그 필드는
     * 롤백 대비로 저장 데이터에서 지우지는 않지만, 차단 판정에는 더 이상 쓰지 않는다
     * (traffic-path.ts 참고).
     */
    blockedTargetIds?: string[];
    /**
     * 3단계: NAT_GATEWAY 전용 — 호출(요청+응답 합계) 1건당 평균 처리 바이트(KB). usage-based-cost.ts의
     * DEFAULT_NAT_AVG_PAYLOAD_KB_PER_CALL(5KB, 가정값) 참고.
     */
    natAvgPayloadKbPerCall?: number;
    /**
     * 3단계: LAMBDA 전용 — 메모리 크기(MB, 128~10,240). usage-based-cost.ts의
     * DEFAULT_LAMBDA_MEMORY_MB(128MB, AWS 콘솔 기본값) 참고.
     */
    lambdaMemoryMb?: number;
    /**
     * 3단계: LAMBDA 전용 — 평균 실행 시간(ms). usage-based-cost.ts의
     * DEFAULT_LAMBDA_AVG_DURATION_MS(200ms, 가정값) 참고.
     */
    lambdaAvgDurationMs?: number;
    /**
     * 3단계: LAMBDA 전용 — 아키텍처(x86_64/arm64). usage-based-cost.ts의
     * DEFAULT_LAMBDA_ARCHITECTURE(x86_64, 가정값) 참고.
     */
    lambdaArchitecture?: 'x86_64' | 'arm64';
    /** 4단계: LAMBDA 전용 — 프로비전해둘 동시성(인스턴스) 수. 비워두거나 0이면 미사용. */
    lambdaProvisionedConcurrency?: number;
    /** 4단계: LAMBDA 전용 — 함수당 임시 스토리지(MB, 512~10,240). 비워두면 AWS 기본값(512MB, 무료). */
    lambdaEphemeralStorageMb?: number;
    /**
     * 5단계: API_GATEWAY 전용 — HTTP API와 REST API 중 어느 걸 쓰는지. 가격 체계가 완전히 달라서
     * 사용자가 직접 고른다. 비워두면 AWS가 새 API에 권장하는 기본값(HTTP)으로 계산한다
     * (usage-based-cost.ts의 DEFAULT_API_GATEWAY_TYPE 참고).
     */
    apiGatewayType?: 'HTTP' | 'REST';
    /**
     * 9단계: DYNAMODB 전용 — 평균 아이템 크기(KB). 비워두면 기본값(1KB, 가정)으로 계산한다
     * (usage-based-cost.ts의 DEFAULT_DYNAMODB_ITEM_SIZE_KB 참고).
     */
    dynamoDbItemSizeKb?: number;
    /**
     * 9단계: DYNAMODB 전용 — 전체 요청 중 쓰기 비율(%). 비워두면 기본값(20%, 가정)으로 계산한다
     * (usage-based-cost.ts의 DEFAULT_DYNAMODB_WRITE_RATIO_PERCENT 참고).
     */
    dynamoDbWriteRatioPercent?: number;
    /**
     * 9단계: DYNAMODB 전용 — 읽기 일관성 모드(EVENTUAL/STRONG). 비워두면 AWS 기본 동작인
     * EVENTUAL(더 저렴함)로 계산한다(usage-based-cost.ts의 DEFAULT_DYNAMODB_CONSISTENCY 참고).
     */
    dynamoDbConsistency?: 'EVENTUAL' | 'STRONG';
    /**
     * 9단계: DYNAMODB 전용 — 테이블에 저장된 데이터량(GB). 비워두면 스토리지 요금은 0으로 본다
     * (하한값 원칙 — AWS 기본값이 아니라 "입력 안 함" 취급).
     */
    dynamoDbStorageGb?: number;
    /**
     * 10단계: S3 전용 — 스토리지 클래스(Standard/Standard-IA/Glacier). 비워두면 기본값(STANDARD)으로
     * 계산한다(usage-based-cost.ts의 DEFAULT_S3_STORAGE_CLASS 참고).
     */
    s3StorageClass?: 'STANDARD' | 'STANDARD_IA' | 'GLACIER';
    /**
     * 10단계: S3 전용 — 전체 요청 중 PUT/COPY/POST/LIST 비율(%). 비워두면 기본값(10%, 가정)으로
     * 계산한다(usage-based-cost.ts의 DEFAULT_S3_PUT_RATIO_PERCENT 참고).
     */
    s3PutRatioPercent?: number;
    /**
     * 10단계: S3 전용 — 버킷에 저장된 데이터량(GB). 비워두면 스토리지 요금은 0으로 본다(하한값
     * 원칙 — DynamoDB의 dynamoDbStorageGb와 같은 처리).
     */
    s3StorageGb?: number;
    /**
     * 10단계: SQS 전용 — 표준 큐(STANDARD)와 FIFO 큐 중 어느 걸 쓰는지. 가격이 달라서 사용자가
     * 직접 고른다. 비워두면 AWS가 새 큐에 권장하는 기본값(STANDARD)으로 계산한다
     * (usage-based-cost.ts의 DEFAULT_SQS_QUEUE_TYPE 참고).
     */
    sqsQueueType?: 'STANDARD' | 'FIFO';
    /**
     * 10단계: SQS 전용 — 메시지 1건당 발생하는 API 요청 수(Send+Receive+Delete 기준 기본값 3).
     * 비워두면 기본값으로 계산한다(usage-based-cost.ts의 DEFAULT_SQS_REQUESTS_PER_MESSAGE 참고).
     */
    sqsRequestsPerMessage?: number;
    /**
     * 11단계: WAF 전용 — 이 Web ACL에 등록된 과금 대상 규칙 수(커스텀 규칙 + 관리형 규칙 그룹
     * 합계, 각각 규칙 1개로 과금). 비워두면 기본값(1개)으로 계산한다(usage-based-cost.ts의
     * DEFAULT_WAF_RULE_COUNT 참고).
     */
    wafRuleCount?: number;
    /**
     * 12단계: Kinesis Data Streams 전용 — 레코드 1건의 평균 크기(KB). 비워두면 기본값(5KB,
     * 가정)으로 계산한다(usage-based-cost.ts의 DEFAULT_KINESIS_AVG_RECORD_SIZE_KB 참고).
     */
    kinesisAvgRecordSizeKb?: number;
    /**
     * 13단계: Kinesis Data Firehose 전용 — 레코드 1건의 평균 크기(KB). 비워두면 기본값(5KB,
     * 가정)으로 계산한다(usage-based-cost.ts의 DEFAULT_FIREHOSE_AVG_RECORD_SIZE_KB 참고).
     */
    firehoseAvgRecordSizeKb?: number;
    /** 13단계: Kinesis Data Firehose 전용 — 포맷 변환(JSON→Parquet/ORC) 사용 여부. 기본 꺼짐. */
    firehoseFormatConversionEnabled?: boolean;
    /** 13단계: Kinesis Data Firehose 전용 — 동적 파티셔닝 사용 여부. 기본 꺼짐. */
    firehoseDynamicPartitioningEnabled?: boolean;
    /**
     * 13단계: Kinesis Data Firehose 전용, firehoseDynamicPartitioningEnabled일 때만 의미 있음 —
     * 동시에 쓰이는 파티션 키 개수(S3 객체 수 추정용). 비워두면 기본값(1개)으로 계산한다.
     */
    firehosePartitionKeyCount?: number;
    /**
     * 13단계: Kinesis Data Firehose 전용, firehoseDynamicPartitioningEnabled일 때만 의미 있음 —
     * 버퍼 크기(MB, S3 객체 수 추정용). 비워두면 기본값(128MB)으로 계산한다.
     */
    firehoseBufferSizeMb?: number;
    /**
     * 13단계: Kinesis Data Firehose 전용, firehoseDynamicPartitioningEnabled일 때만 의미 있음 —
     * JQ 파서 사용 여부. 켜면 한 달 내내(730시간) 켜져 있다고 가정해 요금을 계산한다.
     */
    firehoseJqParserEnabled?: boolean;
  };
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  /** 10단계: 연결선 위에 다는 설명 텍스트 (예: "이미지 업로드", "폴링"). 없으면 라벨 없이 그려진다. */
  label?: string;
  /**
   * 트래픽 전파 — 보통은 저장하지 않고 (출발 노드에서 같은 도착 타입으로 가는 선이 몇 개인지로)
   * 매번 새로 추정한다. 그 추정이 틀렸을 때만 사용자가 직접 골라서 여기 저장한다.
   * "distribution"(분배, 형제끼리 트래픽을 나눠 가짐) / "call"(호출, 요청 1건당 독립적으로 n번 부름)
   * / "replication"(복제, 트래픽이 아니라 데이터 동기화 — 전파·순환 검사에서 제외).
   */
  trafficKindOverride?: 'distribution' | 'call' | 'replication';
  /** kind가 "distribution"일 때 — 같은 그룹(형제) 안에서의 상대적 가중치. 기본값 1. */
  distributionWeight?: number;
  /** kind가 "call"일 때 — 요청 1건당 이 선을 타는 평균 횟수(예: 쓰기 0.6회). 기본값 1. */
  callsPerRequest?: number;
  /**
   * [더 이상 사용 안 함, 15단계부터] 14단계에서 IAM↔컴퓨트 노드 선 전용으로 쓰던 권한 boolean.
   * 권한 판정이 IAM 노드의 data.blockedTargetIds(역할 단위, 대상별)로 옮겨가면서 차단 판정에는
   * 더 이상 쓰이지 않는다. 옛 저장본과의 호환을 위해 필드 자체는 남겨두되(읽지도 쓰지도 않음),
   * 새 코드에서 이 값을 읽어서 판단에 쓰지 않는다.
   */
  iamPermissionGranted?: boolean;
}

export interface ArchitectureGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface ArchitectureSummary {
  id: string;
  name: string;
  isPublic: boolean;
  shareToken?: string;
  /** "샘플로 시작하기"로 만들어졌는지 — 이름 접두사가 아니라 생성 시점에 저장된 값으로 판단한다. */
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ArchitectureDetail extends ArchitectureSummary {
  graph: ArchitectureGraph;
}

/** 홈 대시보드 카드에 쓰는 요약 통계. 정적 검증은 항상 최신 그래프 기준으로 실시간 계산하고,
 *  가용성/지연시간은 그 아키텍처의 가장 최근 시뮬레이션 실행 기록에서 가져온다(실행한 적이
 *  없으면 latestSimulation이 null). */
export interface ArchitectureFailedRule {
  ruleCode: string;
  name: string;
  severity: RuleSeverity;
}

export interface ArchitectureValidationSummary {
  passed: boolean;
  /** 정적 검증 규칙 카탈로그 총 개수(현재 5개) — "통과 · 규칙 N/5" 배지에 쓴다. */
  totalCount: number;
  failedCount: number;
  worstSeverity: RuleSeverity | null;
  /** 홈 대시보드의 "아키텍처별 위반 규칙" 패널에 쓰는, 실제로 위반한 규칙 목록. */
  failedRules: ArchitectureFailedRule[];
}

export interface ArchitectureLatestSimulationSummary {
  estimatedAvailabilityPercent: number;
  /** 큐잉 모델이 계산하는 값은 평균 종단 지연시간이지 P99 같은 백분위수가 아니다 — 화면 라벨도
   *  "평균 지연시간"으로 표기할 것. */
  avgLatencyMs: number | null;
  createdAt: string;
}

export interface ArchitectureDashboardSummary extends ArchitectureSummary {
  nodeCount: number;
  validation: ArchitectureValidationSummary;
  latestSimulation: ArchitectureLatestSimulationSummary | null;
  /** 대시보드 카드의 캔버스 미리보기를 그리는 데 쓴다 — 그래프 자체가 작아서 목록 응답에 통째로 실어도 된다. */
  graph: ArchitectureGraph;
}

export interface CreateArchitectureRequest {
  name: string;
  graph: ArchitectureGraph;
  /** 샘플로 시작하기에서 생성할 때만 true로 보낸다. 생략하면 false. */
  isSample?: boolean;
}

export interface UpdateArchitectureRequest {
  name?: string;
  graph?: ArchitectureGraph;
}

export interface ShareArchitectureResponse {
  shareToken: string;
  shareUrl: string;
}
