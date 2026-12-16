import type { ComponentType } from "@nangman/shared-types";
import {
  ArchitectureGroupAutoScalinggroup,
  ArchitectureGroupAWSCloud,
  ArchitectureGroupCorporatedatacenter,
  ArchitectureGroupPrivatesubnet,
  ArchitectureGroupPublicsubnet,
  ArchitectureGroupRegion,
  ArchitectureGroupVirtualprivatecloudVPC,
  ArchitectureServiceAmazonAPIGateway,
  ArchitectureServiceAmazonAthena,
  ArchitectureServiceAmazonAurora,
  ArchitectureServiceAmazonBedrock,
  ArchitectureServiceAmazonCloudFront,
  ArchitectureServiceAmazonCloudWatch,
  ArchitectureServiceAmazonCognito,
  ArchitectureServiceAmazonComprehend,
  ArchitectureServiceAmazonDataFirehose,
  ArchitectureServiceAmazonDocumentDB,
  ArchitectureServiceAmazonDynamoDB,
  ArchitectureServiceAmazonEC2,
  ArchitectureServiceAmazonElastiCache,
  ArchitectureServiceAmazonElasticContainerRegistry,
  ArchitectureServiceAmazonElasticContainerService,
  ArchitectureServiceAmazonElasticKubernetesService,
  ArchitectureServiceAmazonEMR,
  ArchitectureServiceAmazonEventBridge,
  ArchitectureServiceAmazonKinesisDataStreams,
  ArchitectureServiceAmazonOpenSearchService,
  ArchitectureServiceAmazonRDS,
  ArchitectureServiceAmazonRedshift,
  ArchitectureServiceAmazonRekognition,
  ArchitectureServiceAmazonRoute53,
  ArchitectureServiceAmazonSageMaker,
  ArchitectureServiceAmazonSimpleEmailService,
  ArchitectureServiceAmazonSimpleNotificationService,
  ArchitectureServiceAmazonSimpleQueueService,
  ArchitectureServiceAmazonSimpleStorageService,
  ArchitectureServiceAWSAppRunner,
  ArchitectureServiceAWSAppSync,
  ArchitectureServiceAWSCloudFormation,
  ArchitectureServiceAWSCloudTrail,
  ArchitectureServiceAWSCodeBuild,
  ArchitectureServiceAWSCodeCommit,
  ArchitectureServiceAWSCodeDeploy,
  ArchitectureServiceAWSCodePipeline,
  ArchitectureServiceAWSDirectConnect,
  ArchitectureServiceAWSElasticBeanstalk,
  ArchitectureServiceAWSFargate,
  ArchitectureServiceAWSGlobalAccelerator,
  ArchitectureServiceAWSGlue,
  ArchitectureServiceAWSIdentityandAccessManagement,
  ArchitectureServiceAWSIoTCore,
  ArchitectureServiceAWSKeyManagementService,
  ArchitectureServiceAWSLambda,
  ArchitectureServiceAWSSecretsManager,
  ArchitectureServiceAWSShield,
  ArchitectureServiceAWSSitetoSiteVPN,
  ArchitectureServiceAWSStepFunctions,
  ArchitectureServiceAWSTransitGateway,
  ArchitectureServiceAWSWAF,
  ArchitectureServiceAWSXRay,
  ArchitectureServiceElasticLoadBalancing,
  ResourceAmazonVPCInternetGateway,
  ResourceAmazonVPCNATGateway,
  ResourceAWSSystemsManagerParameterStore,
  ResourceUser,
} from "aws-react-icons";
import type { FC } from "react";
import { GenericGroupIcon } from "./icons/GenericGroupIcon";
import { TextBoxIcon } from "./icons/TextBoxIcon";

export type ComponentCategory =
  | "핵심 인프라"
  | "네트워킹"
  | "엣지/보안"
  | "컴퓨트/메시징"
  | "네트워크 경계"
  | "데이터/스트리밍"
  | "CI/CD"
  | "컨테이너/AI·ML"
  | "주석";

export interface ComponentMeta {
  type: ComponentType;
  label: string;
  Icon: FC<{ size?: number | string }>;
  isGroup: boolean;
  category: ComponentCategory;
  /** true면 2/3단계 정적 검증·시뮬레이션 엔진의 계산 대상. false는 아직 시각 요소로만 존재. */
  isSimulated: boolean;
  /** true면 팔레트에서 직접 드래그해 새로 만들 수 없다 (예: GENERIC_GROUP은 선택 후 "묶기"로만 생성). */
  hideFromPalette?: boolean;
  /** 11단계: 이 타입만의 기본 크기가 필요할 때(예: TEXT_BOX는 보통 리프보다 넓어야 함). 없으면 DEFAULT_LEAF_WIDTH/HEIGHT를 쓴다. */
  defaultSize?: { width: number; height: number };
}

/**
 * 전체 컴포넌트 타입 ↔ 실제 AWS 공식 Architecture Icons 매핑.
 * 아이콘 자체에 AWS 공식 색이 들어있어서(EC2=주황, Region=청록 등) 노드 배경은 굳이 타입별로 색칠하지 않는다.
 *
 * "핵심 인프라" 9종만 검증/시뮬레이션 엔진 계산에 들어간다. 나머지(네트워킹/엣지·보안/컴퓨트·메시징)는
 * 사용자 요청으로 추가한 시각적 컴포넌트로, 캔버스에 그려지고 저장은 되지만 SPOF 탐지나 M/M/c 큐잉
 * 계산에는 아직 포함되지 않는다 — 필요해지면 이 표의 isSimulated만 바꾸고 엔진 쪽 규칙을 추가하면 된다.
 *
 * Multi-AZ 전용 아이콘은 이 패키지(공식 아이콘 기반)에 없어서, 가장 가까운 개념인
 * VPC(네트워크 경계 상자) 아이콘으로 대체했다.
 */
export const COMPONENT_META: Record<ComponentType, ComponentMeta> = {
  // 11단계: 트래픽이 어디서 시작되는지 표시하는 용도 — SPOF/큐잉 계산 대상은 아니라서 isSimulated: false.
  USER: {
    type: "USER",
    label: "사용자 (User)",
    Icon: ResourceUser,
    isGroup: false,
    category: "핵심 인프라",
    isSimulated: false,
  },
  LOAD_BALANCER: {
    type: "LOAD_BALANCER",
    label: "로드밸런서",
    Icon: ArchitectureServiceElasticLoadBalancing,
    isGroup: false,
    category: "핵심 인프라",
    isSimulated: true,
  },
  WEB_SERVER: {
    type: "WEB_SERVER",
    label: "웹 서버 (EC2)",
    Icon: ArchitectureServiceAmazonEC2,
    isGroup: false,
    category: "핵심 인프라",
    isSimulated: true,
  },
  DB_PRIMARY: {
    type: "DB_PRIMARY",
    label: "DB Primary (RDS)",
    Icon: ArchitectureServiceAmazonRDS,
    isGroup: false,
    category: "핵심 인프라",
    isSimulated: true,
  },
  DB_REPLICA: {
    type: "DB_REPLICA",
    label: "DB Replica (RDS)",
    Icon: ArchitectureServiceAmazonRDS,
    isGroup: false,
    category: "핵심 인프라",
    isSimulated: true,
  },
  CACHE: {
    type: "CACHE",
    label: "캐시 (ElastiCache)",
    Icon: ArchitectureServiceAmazonElastiCache,
    isGroup: false,
    category: "핵심 인프라",
    isSimulated: true,
  },
  CDN: {
    type: "CDN",
    label: "CDN (CloudFront)",
    Icon: ArchitectureServiceAmazonCloudFront,
    isGroup: false,
    category: "핵심 인프라",
    isSimulated: true,
  },
  AUTO_SCALING_GROUP: {
    type: "AUTO_SCALING_GROUP",
    label: "Auto Scaling Group",
    Icon: ArchitectureGroupAutoScalinggroup,
    // 9단계: 실제 AWS의 ASG는 한 서브넷/AZ에 갇히지 않고 여러 곳에 걸쳐 있는 게 정상이라,
    // VPC/Subnet 같은 물리적 그룹(parentId 소속)이 아니라 Target Group과 같은 논리적 그룹으로 바꿨다.
    // isGroup을 false로 둬야 팔레트 드롭 시 다른 컴포넌트가 실수로 "물리적으로" 안에 안 들어간다.
    // 팔레트에는 그대로 남겨둔다 — 예전처럼 캔버스에 먼저 놓고 그 위로 웹 서버를 드롭해서 채우는
    // 방식도 여전히 되고(ArchitectureCanvas의 findLogicalGroupAt 참고), 여러 서브넷에 걸치고
    // 싶을 땐 기존 노드를 선택해 "ASG로 묶기" 버튼을 쓰면 된다.
    isGroup: false,
    category: "핵심 인프라",
    isSimulated: true,
  },
  MULTI_AZ_GROUP: {
    type: "MULTI_AZ_GROUP",
    label: "Multi-AZ 그룹",
    Icon: ArchitectureGroupVirtualprivatecloudVPC,
    isGroup: true,
    category: "핵심 인프라",
    isSimulated: true,
  },
  MULTI_REGION_GROUP: {
    type: "MULTI_REGION_GROUP",
    label: "Multi-Region 그룹",
    Icon: ArchitectureGroupRegion,
    isGroup: true,
    category: "핵심 인프라",
    isSimulated: true,
  },
  GENERIC_GROUP: {
    type: "GENERIC_GROUP",
    label: "그룹",
    Icon: GenericGroupIcon,
    isGroup: true,
    category: "핵심 인프라",
    isSimulated: false,
    hideFromPalette: true,
  },
  VPN_GATEWAY: {
    type: "VPN_GATEWAY",
    label: "Site-to-Site VPN",
    Icon: ArchitectureServiceAWSSitetoSiteVPN,
    isGroup: false,
    category: "네트워킹",
    isSimulated: false,
  },
  DIRECT_CONNECT: {
    type: "DIRECT_CONNECT",
    label: "Direct Connect",
    Icon: ArchitectureServiceAWSDirectConnect,
    isGroup: false,
    category: "네트워킹",
    isSimulated: false,
  },
  TRANSIT_GATEWAY: {
    type: "TRANSIT_GATEWAY",
    label: "Transit Gateway",
    Icon: ArchitectureServiceAWSTransitGateway,
    isGroup: false,
    category: "네트워킹",
    isSimulated: false,
  },
  // 12단계: NAT-001(이중화 여부) 검증 대상으로 추가.
  NAT_GATEWAY: {
    type: "NAT_GATEWAY",
    label: "NAT Gateway",
    Icon: ResourceAmazonVPCNATGateway,
    isGroup: false,
    category: "네트워킹",
    isSimulated: true,
  },
  INTERNET_GATEWAY: {
    type: "INTERNET_GATEWAY",
    label: "Internet Gateway",
    Icon: ResourceAmazonVPCInternetGateway,
    isGroup: false,
    category: "네트워킹",
    isSimulated: false,
  },
  GLOBAL_ACCELERATOR: {
    type: "GLOBAL_ACCELERATOR",
    label: "Global Accelerator",
    Icon: ArchitectureServiceAWSGlobalAccelerator,
    isGroup: false,
    category: "네트워킹",
    isSimulated: false,
  },
  // 13단계: SEC-002(진입점의 WAF 보호 여부)가 "이 노드가 WAF인지"를 직접 확인하는 대상.
  WAF: {
    type: "WAF",
    label: "WAF",
    Icon: ArchitectureServiceAWSWAF,
    isGroup: false,
    category: "엣지/보안",
    isSimulated: true,
  },
  SHIELD: {
    type: "SHIELD",
    label: "Shield",
    Icon: ArchitectureServiceAWSShield,
    isGroup: false,
    category: "엣지/보안",
    isSimulated: false,
  },
  // 12단계: SPOF-001/시뮬레이션의 "진입점" 역할로 로드밸런서와 함께 계산 대상에 추가.
  API_GATEWAY: {
    type: "API_GATEWAY",
    label: "API Gateway",
    Icon: ArchitectureServiceAmazonAPIGateway,
    isGroup: false,
    category: "엣지/보안",
    isSimulated: true,
  },
  ROUTE53: {
    type: "ROUTE53",
    label: "Route 53",
    Icon: ArchitectureServiceAmazonRoute53,
    isGroup: false,
    category: "엣지/보안",
    isSimulated: false,
  },
  IAM: {
    type: "IAM",
    label: "IAM",
    Icon: ArchitectureServiceAWSIdentityandAccessManagement,
    isGroup: false,
    category: "엣지/보안",
    isSimulated: false,
  },
  // 14단계: SEC-003(데이터 저장소의 KMS 암호화 연결 여부)이 "이 노드가 KMS인지"를 직접 확인하는 대상.
  KMS: {
    type: "KMS",
    label: "KMS",
    Icon: ArchitectureServiceAWSKeyManagementService,
    isGroup: false,
    category: "엣지/보안",
    isSimulated: true,
  },
  CLOUDTRAIL: {
    type: "CLOUDTRAIL",
    label: "CloudTrail",
    Icon: ArchitectureServiceAWSCloudTrail,
    isGroup: false,
    category: "엣지/보안",
    isSimulated: false,
  },
  // 12단계: 컴퓨트 계층(시뮬레이션 M/M/c 큐잉) 계산 대상으로 추가. ASG-001(이중화) 대상은 아니다 —
  // Lambda는 "인스턴스"라는 개념 자체가 없어서 ASG_CAPABLE_COMPUTE_TYPES에는 안 넣었다.
  LAMBDA: {
    type: "LAMBDA",
    label: "Lambda",
    Icon: ArchitectureServiceAWSLambda,
    isGroup: false,
    category: "컴퓨트/메시징",
    isSimulated: true,
  },
  // 13단계: SPOF-001(그래프 연결성만 보는 규칙이라 타입 구분 없이 이미 동작) + QUEUE-001(유입률이
  // 컨슈머 처리 능력을 넘으면 적체 경고) 계산 대상. SQS는 풀(pull) 기반 큐라 "컨슈머가 못 따라가면
  // 메시지가 쌓인다"는 적체 개념이 실제로 있다(ApproximateNumberOfMessagesVisible 지표).
  SQS: {
    type: "SQS",
    label: "SQS",
    Icon: ArchitectureServiceAmazonSimpleQueueService,
    isGroup: false,
    category: "컴퓨트/메시징",
    isSimulated: true,
  },
  // 13단계: SPOF-001 계산 대상으로는 추가하지만 QUEUE-001(적체 경고) 대상은 아니다 — SNS는
  // 구독자에게 바로 밀어주는(push) 방식이라 "쌓인다"는 개념 자체가 없다(실패하면 재시도 후
  // DLQ로 가지, 쌓여서 지연되는 게 아니다).
  SNS: {
    type: "SNS",
    label: "SNS",
    Icon: ArchitectureServiceAmazonSimpleNotificationService,
    isGroup: false,
    category: "컴퓨트/메시징",
    isSimulated: true,
  },
  S3: {
    type: "S3",
    label: "S3",
    Icon: ArchitectureServiceAmazonSimpleStorageService,
    isGroup: false,
    category: "컴퓨트/메시징",
    isSimulated: false,
  },
  STEP_FUNCTIONS: {
    type: "STEP_FUNCTIONS",
    label: "Step Functions",
    Icon: ArchitectureServiceAWSStepFunctions,
    isGroup: false,
    category: "컴퓨트/메시징",
    isSimulated: false,
  },
  // 13단계: SNS와 같은 이유로 SPOF-001만 추가 — 이벤트 버스도 push 방식 전달(실패 시 재시도 +
  // DLQ)이라 적체 개념이 없다.
  EVENTBRIDGE: {
    type: "EVENTBRIDGE",
    label: "EventBridge",
    Icon: ArchitectureServiceAmazonEventBridge,
    isGroup: false,
    category: "컴퓨트/메시징",
    isSimulated: true,
  },
  APPSYNC: {
    type: "APPSYNC",
    label: "AppSync",
    Icon: ArchitectureServiceAWSAppSync,
    isGroup: false,
    category: "컴퓨트/메시징",
    isSimulated: false,
  },
  // 12단계: 컴퓨트 계층(시뮬레이션) + ASG-001(이중화) 계산 대상으로 추가 — 로드밸런싱 환경이면
  // 실제로 AWS가 내부에 EC2 Auto Scaling Group을 만들어 관리한다.
  // 8단계: 그래서 비용도 ECS와 같은 이유로 WEB_SERVER와 같은 EC2 인스턴스 프리셋 기반으로 계산한다
  // (node-cost.ts의 PRESET_SELECTABLE_TYPES 참고) — Beanstalk 자체는 AWS 공식 입장상 무료, 이
  // 노드가 곧 그 안의 EC2 인스턴스다.
  ELASTIC_BEANSTALK: {
    type: "ELASTIC_BEANSTALK",
    label: "Elastic Beanstalk",
    Icon: ArchitectureServiceAWSElasticBeanstalk,
    isGroup: false,
    category: "컴퓨트/메시징",
    isSimulated: true,
  },
  SES: {
    type: "SES",
    label: "SES (이메일)",
    Icon: ArchitectureServiceAmazonSimpleEmailService,
    isGroup: false,
    category: "컴퓨트/메시징",
    isSimulated: false,
  },
  // 9단계: Region > AZ > VPC > Subnet처럼 겹쳐서 그리는 경계 상자.
  REGION: {
    type: "REGION",
    label: "Region",
    Icon: ArchitectureGroupRegion,
    isGroup: true,
    category: "네트워크 경계",
    isSimulated: false,
  },
  AWS_CLOUD: {
    type: "AWS_CLOUD",
    label: "AWS Cloud",
    Icon: ArchitectureGroupAWSCloud,
    isGroup: true,
    category: "네트워크 경계",
    isSimulated: false,
  },
  VPC: {
    type: "VPC",
    label: "VPC",
    Icon: ArchitectureGroupVirtualprivatecloudVPC,
    isGroup: true,
    category: "네트워크 경계",
    isSimulated: false,
  },
  // 13단계: SEC-001(데이터 저장소의 Public Subnet 노출 여부)이 조상 타입으로 직접 확인하는 대상.
  PUBLIC_SUBNET: {
    type: "PUBLIC_SUBNET",
    label: "Public Subnet",
    Icon: ArchitectureGroupPublicsubnet,
    isGroup: true,
    category: "네트워크 경계",
    isSimulated: true,
  },
  PRIVATE_SUBNET: {
    type: "PRIVATE_SUBNET",
    label: "Private Subnet",
    Icon: ArchitectureGroupPrivatesubnet,
    isGroup: true,
    category: "네트워크 경계",
    isSimulated: false,
  },
  AVAILABILITY_ZONE: {
    type: "AVAILABILITY_ZONE",
    label: "Availability Zone",
    // AWS 공식 아이콘 세트에 AZ 전용 경계 상자 아이콘이 없어서(Region/VPC/Subnet과 달리),
    // GENERIC_GROUP과 동일한 범용 아이콘으로 대체했다.
    Icon: GenericGroupIcon,
    isGroup: true,
    category: "네트워크 경계",
    isSimulated: false,
  },
  CORPORATE_DATACENTER: {
    type: "CORPORATE_DATACENTER",
    label: "Corporate Data Center",
    Icon: ArchitectureGroupCorporatedatacenter,
    isGroup: true,
    category: "네트워크 경계",
    isSimulated: false,
  },
  // 9단계: IoT/스트리밍 참고 아키텍처에 나온 서비스.
  IOT_CORE: {
    type: "IOT_CORE",
    label: "AWS IoT Core",
    Icon: ArchitectureServiceAWSIoTCore,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: false,
  },
  // 13단계: SQS와 같은 이유로 QUEUE-001 대상 — 샤드 기반이라 컨슈머가 유입 속도를 못 따라가면
  // 실제로 지연(쌓임)이 생긴다(GetRecords.IteratorAgeMilliseconds 지표가 바로 이걸 잰다).
  KINESIS_DATA_STREAMS: {
    type: "KINESIS_DATA_STREAMS",
    label: "Kinesis Data Streams",
    Icon: ArchitectureServiceAmazonKinesisDataStreams,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: true,
  },
  // 13단계: SPOF-001만 추가 — Firehose는 완전관리형 자동 버퍼링/전달 파이프라서(사용자가 정하는
  // "컨슈머 처리 능력"이라는 개념 자체가 없다) 적체 경고 대상이 아니다.
  KINESIS_DATA_FIREHOSE: {
    type: "KINESIS_DATA_FIREHOSE",
    label: "Kinesis Data Firehose",
    Icon: ArchitectureServiceAmazonDataFirehose,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: true,
  },
  // 12단계: 데이터 저장소 계층(SPOF-001, 시뮬레이션) 계산 대상으로 추가. MULTIAZ-001 대상은 아니다 —
  // 스토리지가 항상 자동으로 3개 가용 영역에 복제돼서, "Multi-AZ 그룹에 넣었는지"를 물을 수 없다.
  AURORA: {
    type: "AURORA",
    label: "Aurora",
    Icon: ArchitectureServiceAmazonAurora,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: true,
  },
  // 13단계: DB-002(읽기 확장용 복제본) 확장 대상 — Aurora Replica는 최대 15개까지 만들 수 있는
  // 읽기 전용 복제 인스턴스. AWS 공식 아이콘 세트에 별도 아이콘이 없어서(DB_REPLICA가 RDS 아이콘을
  // 재사용하는 것과 같은 사정) Aurora와 같은 아이콘을 쓴다.
  AURORA_REPLICA: {
    type: "AURORA_REPLICA",
    label: "Aurora Replica",
    Icon: ArchitectureServiceAmazonAurora,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: true,
  },
  COGNITO: {
    type: "COGNITO",
    label: "Cognito",
    Icon: ArchitectureServiceAmazonCognito,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: false,
  },
  // 12단계: Aurora와 같은 이유로 데이터 저장소 계층에는 추가하지만 MULTIAZ-001 대상은 아니다.
  DOCUMENT_DB: {
    type: "DOCUMENT_DB",
    // 참고 이미지의 "MongoDB"는 AWS 공식 아이콘이 아니라서(서드파티 제품), 가장 가까운 AWS 매니지드
    // 서비스인 DocumentDB(MongoDB 호환)로 대체했다.
    label: "DocumentDB (MongoDB 호환)",
    Icon: ArchitectureServiceAmazonDocumentDB,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: true,
  },
  // 13단계: DB-002(읽기 확장용 복제본) 확장 대상 — DocumentDB도 Aurora와 같은 구조(최대 15개
  // 복제 인스턴스)라 같은 질문이 성립한다.
  DOCUMENT_DB_REPLICA: {
    type: "DOCUMENT_DB_REPLICA",
    label: "DocumentDB Replica",
    Icon: ArchitectureServiceAmazonDocumentDB,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: true,
  },
  // 12단계: "실무에서 자주 쓰는 핵심 서비스 위주로 더 추가해달라"는 요청으로 보강한 데이터/분석 서비스.
  // 12단계: DynamoDB도 데이터 저장소 계층에 추가하지만, 리전 내 AZ 복제가 항상 자동이라
  // MULTIAZ-001 대상은 아니다(Global Tables는 리전 간 복제라 별개 개념 — 범위 밖).
  DYNAMODB: {
    type: "DYNAMODB",
    label: "DynamoDB",
    Icon: ArchitectureServiceAmazonDynamoDB,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: true,
  },
  // 12단계: Redshift/OpenSearch는 RDS처럼 Multi-AZ를 사용자가 직접 켜고 끌 수 있는 서비스라
  // MULTIAZ-001 대상에도 포함했다.
  REDSHIFT: {
    type: "REDSHIFT",
    label: "Redshift",
    Icon: ArchitectureServiceAmazonRedshift,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: true,
  },
  OPENSEARCH: {
    type: "OPENSEARCH",
    label: "OpenSearch",
    Icon: ArchitectureServiceAmazonOpenSearchService,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: true,
  },
  GLUE: {
    type: "GLUE",
    label: "Glue",
    Icon: ArchitectureServiceAWSGlue,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: false,
  },
  ATHENA: {
    type: "ATHENA",
    label: "Athena",
    Icon: ArchitectureServiceAmazonAthena,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: false,
  },
  EMR: {
    type: "EMR",
    label: "EMR",
    Icon: ArchitectureServiceAmazonEMR,
    isGroup: false,
    category: "데이터/스트리밍",
    isSimulated: false,
  },
  // 9단계: CI/CD 파이프라인 참고 아키텍처에 나온 서비스.
  CODEPIPELINE: {
    type: "CODEPIPELINE",
    label: "CodePipeline",
    Icon: ArchitectureServiceAWSCodePipeline,
    isGroup: false,
    category: "CI/CD",
    isSimulated: false,
  },
  CODEBUILD: {
    type: "CODEBUILD",
    label: "CodeBuild",
    Icon: ArchitectureServiceAWSCodeBuild,
    isGroup: false,
    category: "CI/CD",
    isSimulated: false,
  },
  CLOUDFORMATION: {
    type: "CLOUDFORMATION",
    label: "CloudFormation",
    Icon: ArchitectureServiceAWSCloudFormation,
    isGroup: false,
    category: "CI/CD",
    isSimulated: false,
  },
  CLOUDWATCH: {
    type: "CLOUDWATCH",
    label: "CloudWatch",
    Icon: ArchitectureServiceAmazonCloudWatch,
    isGroup: false,
    category: "CI/CD",
    isSimulated: false,
  },
  PARAMETER_STORE: {
    type: "PARAMETER_STORE",
    label: "Parameter Store",
    Icon: ResourceAWSSystemsManagerParameterStore,
    isGroup: false,
    category: "CI/CD",
    isSimulated: false,
  },
  CODEDEPLOY: {
    type: "CODEDEPLOY",
    label: "CodeDeploy",
    Icon: ArchitectureServiceAWSCodeDeploy,
    isGroup: false,
    category: "CI/CD",
    isSimulated: false,
  },
  CODECOMMIT: {
    type: "CODECOMMIT",
    label: "CodeCommit",
    Icon: ArchitectureServiceAWSCodeCommit,
    isGroup: false,
    category: "CI/CD",
    isSimulated: false,
  },
  XRAY: {
    type: "XRAY",
    label: "X-Ray",
    Icon: ArchitectureServiceAWSXRay,
    isGroup: false,
    category: "CI/CD",
    isSimulated: false,
  },
  // 10단계: reel-gen류 서버리스/컨테이너 파이프라인 참고 아키텍처에 나온 서비스.
  // 12단계: 컴퓨트 계층(시뮬레이션) 계산 대상으로 추가. ASG-001 대상은 아니다 — Fargate는 EC2
  // Auto Scaling Group 자체를 안 쓰고, ECS 서비스의 "원하는 태스크 수"로 스케일링한다.
  FARGATE: {
    type: "FARGATE",
    label: "ECS Fargate Container",
    Icon: ArchitectureServiceAWSFargate,
    // 2단계: Fargate 노드 하나 = 태스크 정의 하나(vCPU/메모리/태스크 수를 노드 자체에 입력)라서,
    // 실제로는 그 안에 다른 리소스를 넣을 일이 없다 — 이중화는 ASG처럼 "안에 넣기"가 아니라
    // FARGATE 노드를 여러 개 나란히 그려서 ECS_SERVICE(논리적 그룹)로 묶는 방식이다
    // (fargate.rule.ts 참고). 전에는 isGroup: true였는데, 그 상태를 쓰는 기능이 전혀 없으면서
    // "뭘 넣으면 의미가 생기나" 하는 혼동만 생겨서 리프로 바꿨다 — 이 변경 때는 이미 저장된
    // 아키텍처에 Fargate 밑에 자식이 있을 수도 있어서, types.ts의 graphToFlow가 불러올 때마다
    // containment.ts의 sanitizeStaleGroupChildren으로 그 자식들을 자동으로 정리한다.
    isGroup: false,
    category: "핵심 인프라",
    isSimulated: true,
  },
  ECR: {
    type: "ECR",
    label: "ECR",
    Icon: ArchitectureServiceAmazonElasticContainerRegistry,
    isGroup: false,
    category: "CI/CD",
    isSimulated: false,
  },
  SECRETS_MANAGER: {
    type: "SECRETS_MANAGER",
    label: "Secrets Manager",
    Icon: ArchitectureServiceAWSSecretsManager,
    isGroup: false,
    category: "CI/CD",
    isSimulated: false,
  },
  TARGET_GROUP: {
    type: "TARGET_GROUP",
    label: "Target Group",
    // AWS 공식 아이콘 세트에 Target Group 전용 아이콘이 없어서(Availability Zone과 동일한 사정)
    // 범용 아이콘으로 대체하고, 대신 테두리 색(빨강)으로 "이건 물리적 그룹과 다르다"를 구분한다.
    Icon: GenericGroupIcon,
    // 물리적 컨테이너(parentId 소속 변경)가 아니라 논리적 그룹이라 isGroup은 false로 둔다 —
    // 그래야 팔레트 드롭 시 다른 컴포넌트가 실수로 이 안에 "물리적으로" 들어가지 않는다.
    isGroup: false,
    category: "핵심 인프라",
    isSimulated: false,
    hideFromPalette: true,
  },
  // 13단계: FARGATE-001(이중화) 전용 논리적 그룹 — Fargate 컨테이너는 EC2 Auto Scaling Group이
  // 아니라 ECS 서비스의 "원하는 태스크 수"로 이중화되기 때문에, AUTO_SCALING_GROUP과 구분한다.
  ECS_SERVICE: {
    type: "ECS_SERVICE",
    label: "ECS 서비스",
    // Target Group/AZ와 같은 사정으로 공식 아이콘이 없어서 범용 아이콘으로 대체한다.
    Icon: GenericGroupIcon,
    isGroup: false,
    category: "핵심 인프라",
    isSimulated: true,
    hideFromPalette: true,
  },
  // 12단계: "3-Tier 위주라 EKS, SageMaker 같은 리소스가 없다"는 팀원 피드백으로 추가한
  // 컨테이너/AI·ML 서비스. 아직 검증/시뮬레이션 엔진 계산 대상은 아니라 isSimulated: false.
  EKS: {
    type: "EKS",
    label: "EKS (Kubernetes)",
    Icon: ArchitectureServiceAmazonElasticKubernetesService,
    isGroup: false,
    category: "컨테이너/AI·ML",
    isSimulated: false,
  },
  SAGEMAKER: {
    type: "SAGEMAKER",
    label: "SageMaker",
    Icon: ArchitectureServiceAmazonSageMaker,
    isGroup: false,
    category: "컨테이너/AI·ML",
    isSimulated: false,
  },
  // 12단계: 컴퓨트 계층(시뮬레이션) + ASG-001(이중화) 계산 대상으로 추가 — EC2 launch type
  // 기준으로, 밑에 진짜 EC2 Auto Scaling Group(ASG capacity provider)이 있다고 본다.
  // 6단계: 그래서 비용도 WEB_SERVER와 같은 EC2 인스턴스 프리셋 기반으로 계산한다(node-cost.ts의
  // PRESET_SELECTABLE_TYPES 참고) — ECS 컨트롤 플레인 자체는 무료, 이 노드가 곧 그 EC2 인스턴스다.
  ECS: {
    type: "ECS",
    label: "ECS (컨테이너)",
    Icon: ArchitectureServiceAmazonElasticContainerService,
    isGroup: false,
    category: "컨테이너/AI·ML",
    isSimulated: true,
  },
  // 12단계: 컴퓨트 계층(시뮬레이션) 계산 대상으로 추가. ASG-001 대상은 아니다 — App Runner는
  // 자체 동시성 기반 스케일링이라 EC2 ASG도 ECS 서비스도 아니다.
  APP_RUNNER: {
    type: "APP_RUNNER",
    label: "App Runner",
    Icon: ArchitectureServiceAWSAppRunner,
    isGroup: false,
    category: "컨테이너/AI·ML",
    isSimulated: true,
  },
  BEDROCK: {
    type: "BEDROCK",
    label: "Bedrock",
    Icon: ArchitectureServiceAmazonBedrock,
    isGroup: false,
    category: "컨테이너/AI·ML",
    isSimulated: false,
  },
  REKOGNITION: {
    type: "REKOGNITION",
    label: "Rekognition",
    Icon: ArchitectureServiceAmazonRekognition,
    isGroup: false,
    category: "컨테이너/AI·ML",
    isSimulated: false,
  },
  COMPREHEND: {
    type: "COMPREHEND",
    label: "Comprehend",
    Icon: ArchitectureServiceAmazonComprehend,
    isGroup: false,
    category: "컨테이너/AI·ML",
    isSimulated: false,
  },
  // 11단계: 리소스에 안 걸린 자유 텍스트 — 다이어그램 제목/메모용. 기본 크기를 리프보다 넓게 잡는다.
  TEXT_BOX: {
    type: "TEXT_BOX",
    label: "텍스트 박스",
    Icon: TextBoxIcon,
    isGroup: false,
    category: "주석",
    isSimulated: false,
    defaultSize: { width: 180, height: 90 },
  },
};

const COMPONENT_CATEGORY_ORDER: ComponentCategory[] = [
  "핵심 인프라",
  "네트워크 경계",
  "네트워킹",
  "엣지/보안",
  "데이터/스트리밍",
  "컴퓨트/메시징",
  "CI/CD",
  "컨테이너/AI·ML",
  "주석",
];

/** 팔레트가 카테고리별 섹션으로 렌더링할 때 쓰는 순서. COMPONENT_META의 키 순서를 그대로 원천으로 삼는다. */
export const COMPONENT_PALETTE_SECTIONS: { category: ComponentCategory; types: ComponentType[] }[] =
  COMPONENT_CATEGORY_ORDER.map((category) => ({
    category,
    types: (Object.values(COMPONENT_META) as ComponentMeta[])
      .filter((meta) => meta.category === category && !meta.hideFromPalette)
      .map((meta) => meta.type),
  }));

export const DEFAULT_GROUP_WIDTH = 360;
export const DEFAULT_GROUP_HEIGHT = 220;

/** 리프 노드(웹서버/DB 등)를 처음 캔버스에 놓을 때의 기본 크기이자, 저장된 크기가 없는 옛 데이터를 불러올 때의 기본값. */
export const DEFAULT_LEAF_WIDTH = 110;
export const DEFAULT_LEAF_HEIGHT = 90;

/** 11단계: 리프 노드를 손으로 리사이즈할 때 허용하는 최소 크기 — 아이콘(36px)+이름표가 겨우 보일 정도. */
export const LEAF_MIN_WIDTH = 80;
export const LEAF_MIN_HEIGHT = 70;

/** 11단계: 텍스트 박스(주석) 리사이즈 최소 크기 — 글자 한 줄 + 글자 크기 선택 칸이 겨우 보일 정도. */
export const TEXT_BOX_MIN_WIDTH = 100;
export const TEXT_BOX_MIN_HEIGHT = 60;

/** 텍스트 박스의 "작게/보통/크게" 글자 크기 — 자유 입력 대신 고정 단계로만 고르게 해서 더 쉽게 쓰게 한다. */
export const TEXT_BOX_FONT_SIZE_CLASSES: Record<"sm" | "md" | "lg", string> = {
  sm: "text-xs",
  md: "text-sm",
  lg: "text-lg",
};
export const DEFAULT_TEXT_BOX_FONT_SIZE: "sm" | "md" | "lg" = "md";

/** "그룹으로 묶기" 시, 선택된 노드들의 바운딩 박스 바깥으로 얼마나 여백을 둘지. */
export const GROUP_PADDING = 48;
/** GroupNode 헤더(아이콘+이름표) 높이만큼은 위쪽에 더 띄워서 자식 노드가 헤더와 겹치지 않게 한다. */
export const GROUP_HEADER_HEIGHT = 32;

/** 9단계: 그룹을 그룹 안에 중첩할 때/사용자가 손으로 리사이즈할 때 허용하는 최소 크기. */
export const NESTED_GROUP_MIN_WIDTH = 160;
export const NESTED_GROUP_MIN_HEIGHT = 100;

/**
 * 9단계: 중첩된 그룹들이 전부 같은 회색 점선 테두리라 어디서부터 어디까지가 한 박스인지 눈으로
 * 구분이 안 된다는 피드백을 받고, 중첩 깊이(0=최상위, 1=그 안, 2=그 안의 안, …)에 따라 테두리 색을
 * 순환시키기로 했다. 5개를 넘어가는 깊이는 다시 처음 색부터 반복한다.
 */
export const NESTING_BORDER_COLORS = [
  "border-gray-400",
  "border-blue-400",
  "border-emerald-500",
  "border-amber-500",
  "border-pink-500",
] as const;

/**
 * 9단계: 물리적 컨테이너(GroupNode)의 반투명 배경이 다른 노드를 가려버리는 문제 — 특히 논리적
 * 그룹(ASG/Target Group) 이름표가 Subnet 배경에 덮여 흐릿해 보이던 문제를 겪고 나서, 노드 종류별로
 * z-index 등급을 나눈다. 물리 컨테이너는 중첩이 깊을수록(자식일수록) 위에 그려져야 부모의 반투명
 * 배경에 덮이지 않고, 논리 그룹은 어떤 물리 컨테이너보다도 항상 위, 실제 컴포넌트(리프 노드)는
 * 항상 맨 위에 있어야 가려지지 않는다. 실제 계산은 ArchitectureCanvas.tsx에서 한다.
 */
export const Z_INDEX_GROUP_BASE = 10;
export const Z_INDEX_GROUP_DEPTH_STEP = 10;
export const Z_INDEX_LOGICAL_GROUP = 500;
export const Z_INDEX_LEAF = 900;

/**
 * 10단계: "앞으로 가져오기/뒤로 보내기" 보정값의 허용 범위. 같은 등급(같은 깊이의 물리 컨테이너끼리,
 * 혹은 리프 노드끼리) 안에서만 순서를 바꿔야 하므로, 가장 좁은 간격인 Z_INDEX_GROUP_DEPTH_STEP(10)보다
 * 작게 clamp해서 보정값이 다음 깊이 등급을 침범하지 않게 한다.
 */
export const Z_ORDER_BIAS_MIN = -5;
export const Z_ORDER_BIAS_MAX = 5;

/**
 * 9단계: "논리적 그룹" — 물리적 컨테이너(VPC/Subnet 등, parentId 소속)와 달리, 멤버가 서로 다른
 * 컨테이너에 있어도 data.logicalGroupId만 공유해서 경계를 가로질러 하나로 묶여 보인다.
 * Target Group은 참고 이미지의 빨간 테두리를 그대로 따랐고, Auto Scaling Group은 실제 AWS
 * 아이콘 색(주황)에 맞춰 구분했다.
 */
export const LOGICAL_GROUP_TYPES: readonly ComponentType[] = ["TARGET_GROUP", "AUTO_SCALING_GROUP", "ECS_SERVICE"];
export const LOGICAL_GROUP_PADDING = 24;
export const LOGICAL_GROUP_BORDER_COLOR: Partial<Record<ComponentType, string>> = {
  TARGET_GROUP: "border-red-500",
  AUTO_SCALING_GROUP: "border-orange-500",
  // Fargate 아이콘(aws-react-icons)의 브랜드 색(청록)에 맞춰 구분했다.
  ECS_SERVICE: "border-teal-500",
};
export const DEFAULT_LOGICAL_GROUP_BORDER_COLOR = "border-red-500";
