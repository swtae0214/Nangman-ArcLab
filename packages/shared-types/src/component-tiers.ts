import type { ComponentType } from "./architecture.js";

/**
 * 12단계: SPOF/시뮬레이션(M/M/c) 엔진이 지금까지 LOAD_BALANCER/WEB_SERVER/DB_PRIMARY/DB_REPLICA
 * 4개 타입만 하드코딩해서 다루던 걸, "역할"별로 묶어서 같은 역할의 다른 AWS 서비스도 같이
 * 계산되게 한다. 어떤 타입을 어느 묶음에 넣을지는 AWS 서비스 자체의 실제 동작 방식을 확인하고
 * 정했다 — 예를 들어 Aurora/DynamoDB는 스토리지가 항상 자동으로 여러 AZ에 복제되는 서비스라
 * MULTI_AZ_TOGGLE_DATA_TYPES에서 빠진다(RDS처럼 "켜고 끌 수 있는" 설정이 원래 없다).
 */

/** 그래프의 "진입점" 역할 — SPOF-001(LB→DB 경로 단절 검사)과 시뮬레이션 파이프라인의 시작점. */
export const ENTRY_COMPONENT_TYPES: ComponentType[] = ["LOAD_BALANCER", "API_GATEWAY"];

/**
 * 요청을 처리하는 "컴퓨트" 역할 — 시뮬레이션(M/M/c 큐잉)의 웹 서버 계층과 같은 자리에 들어간다.
 * 프리셋(처리 능력 데이터)이 아직 없는 타입은 기존 폴백(기본값 100 RPS + 경고)으로 계산된다.
 */
export const COMPUTE_COMPONENT_TYPES: ComponentType[] = [
  "WEB_SERVER",
  "LAMBDA",
  "FARGATE",
  "ECS",
  "APP_RUNNER",
  "ELASTIC_BEANSTALK",
];

/**
 * "데이터 저장소" 역할 — SPOF-001의 도착점, 시뮬레이션의 DB 계층과 같은 자리에 들어간다.
 * S3는 일부러 뺐다: 정적 자산 저장용으로 주로 옆가지에 붙지, LB→...→DB처럼 요청이 직렬로
 * 지나가는 경로 한가운데 있는 경우가 흔치 않아서, 넣으면 엉뚱한 SPOF/병목 오탐이 날 수 있다.
 */
export const DATA_COMPONENT_TYPES: ComponentType[] = [
  "DB_PRIMARY",
  "DB_REPLICA",
  "AURORA",
  "AURORA_REPLICA",
  "DOCUMENT_DB",
  "DOCUMENT_DB_REPLICA",
  "REDSHIFT",
  "OPENSEARCH",
  "DYNAMODB",
];

/**
 * 1단계: 비용 탭/백엔드 비용 추정이 "프리셋(인스턴스 타입)을 고르면 고정 시간당 요금"으로 계산하는
 * 타입. apps/web의 node-cost.ts와 apps/api의 cost.util.ts가 각자 이 목록을 하드코딩해서 따로
 * 들고 있다가, 1단계에서 Aurora 등 A1 타입을 추가할 때 apps/web만 갱신하고 apps/api(시뮬레이션/
 * What-if가 쓰는 비용 추정)는 빠뜨린 적이 있다(2단계에서 발견) — 이제 한 곳에서만 관리한다.
 * 6단계: ECS(EC2 launch type) 추가 — component-meta.ts 주석대로 이 노드는 "밑에 진짜 EC2 Auto
 * Scaling Group이 있다"는 뜻이라, WEB_SERVER와 완전히 같은 EC2 인스턴스 프리셋/가격을 그대로
 * 재사용한다(ECS 컨트롤 플레인 자체는 AWS가 과금하지 않는다 — Fargate launch type은 FARGATE
 * 노드가 이미 별도로 사용량 기반 계산을 한다). 8단계: ELASTIC_BEANSTALK도 같은 이유로 추가했다 —
 * AWS 공식 입장이 "Beanstalk 자체는 무료, 그 안에서 실제로 띄우는 EC2/ELB 등 리소스만 과금"이고,
 * component-meta.ts 주석대로 이 캔버스에서는 "로드밸런싱 환경이면 내부에 EC2 Auto Scaling Group을
 * 만들어 관리한다"고 본다.
 */
export const PRESET_SELECTABLE_TYPES: ComponentType[] = [
  "WEB_SERVER",
  "DB_PRIMARY",
  "DB_REPLICA",
  "CACHE",
  "AURORA",
  "AURORA_REPLICA",
  "DOCUMENT_DB",
  "DOCUMENT_DB_REPLICA",
  "REDSHIFT",
  "OPENSEARCH",
  "ECS",
  "ELASTIC_BEANSTALK",
];

/**
 * 실제로 AWS 요금이 붙는(=프리셋을 고를 수 있거나, CDN/LOAD_BALANCER처럼 사용량 기반으로 계산되는)
 * 컴포넌트 타입 — 비용 탭의 "계산 대상"과 백엔드 비용 추정이 공통으로 쓰는 허용 목록. 2단계에서
 * FARGATE(usage-based: vCPU-시간 + GB-시간)를 추가했다. 3단계: NAT_GATEWAY(usage-based: 시간당
 * 고정 요금 + GB당 데이터 처리 요금), LAMBDA(usage-based: 요청 요금 + 실행 시간 GB-초 요금)를
 * 추가했다. 5단계: API_GATEWAY(usage-based: 요청당 과금, HTTP/REST 타입별로 다른 단가)를 추가했다.
 * 7단계: APP_RUNNER(usage-based: Active 인스턴스 vCPU-시간+GB-시간 + Provisioned 최소 인스턴스
 * GB-시간, FARGATE처럼 vCPU/메모리를 직접 고름)를 추가했다. 9단계: DYNAMODB(usage-based: On-Demand
 * 모드, 쓰기/읽기 요청 단위(WRU/RRU) + 스토리지 GB-월 — Provisioned 모드는 범위 밖, 백로그)를
 * 추가했다. 10단계: S3(usage-based: 스토리지 클래스별 저장료 + 요청료 — Standard/Standard-IA/
 * Glacier 3개 클래스만, Glacier 검색 요금은 범위 밖), SQS(usage-based: 요청당 과금, 메시지당
 * 요청 배수 적용), SNS(usage-based: 발행 요청 + 구독자별 전달 요금, SQS/Lambda 구독은 무료)를
 * 추가했다. 11단계: Route 53(usage-based: 호스팅 영역 1개 고정 + 표준 쿼리 요금만, 라우팅 정책별
 * 쿼리 요금 차이는 범위 밖), WAF(usage-based: Web ACL 고정 요금 + 규칙 수 직접 입력 + 요청 처리
 * 요금), Global Accelerator(고정 시간당 요금만 — 리전 쌍별 데이터 전송 프리미엄은 범위 밖)를 추가했다.
 * 12단계: Kinesis Data Streams(usage-based, On-Demand 모드만 — 스트림-시간 고정 요금 + 수신/조회
 * GB당 요금, Provisioned 모드·확장 보관·Enhanced Fan-Out은 범위 밖)를 추가했다.
 * 13단계: Kinesis Data Firehose(usage-based, 소스가 Direct PUT이든 Kinesis Data Streams든 같은
 * 티어 요금 — 수신 GB당 3단 티어 요금 + 포맷 변환(선택) + 동적 파티셔닝(선택, GB당 처리 요금·S3
 * 객체 수 요금·JQ 파서 요금 3항목 합산)을 추가했다.
 */
export const COST_RELEVANT_TYPES: ComponentType[] = [
  ...PRESET_SELECTABLE_TYPES,
  "LOAD_BALANCER",
  "CDN",
  "FARGATE",
  "NAT_GATEWAY",
  "LAMBDA",
  "API_GATEWAY",
  "APP_RUNNER",
  "DYNAMODB",
  "S3",
  "SQS",
  "SNS",
  "ROUTE53",
  "WAF",
  "GLOBAL_ACCELERATOR",
  "KINESIS_DATA_STREAMS",
  "KINESIS_DATA_FIREHOSE",
];

/**
 * ASG-001(최소 2대 이상 이중화)을 적용할 수 있는 타입 — "실제로 AWS EC2 Auto Scaling Group을
 * 쓰는 서비스"만 넣었다. Fargate(ASG 자체가 없음, ECS 서비스의 태스크 수로 스케일링)와
 * App Runner(자체 동시성 기반 스케일링)는 진짜 ASG가 아니라서 뺐다 — 이 둘의 이중화 체크는
 * 각자의 메커니즘에 맞는 별도 규칙이 필요하다(TODO, 범위 밖).
 */
export const ASG_CAPABLE_COMPUTE_TYPES: ComponentType[] = ["WEB_SERVER", "ECS", "ELASTIC_BEANSTALK"];

/**
 * MULTIAZ-001(Multi-AZ 그룹 배치 확인)을 적용할 수 있는 타입 — "사용자가 Multi-AZ를 켜고 끌 수
 * 있는" 서비스만 넣었다. Aurora/DocumentDB(스토리지가 항상 자동으로 3개 AZ에 복제)와
 * DynamoDB(리전 내 AZ 복제가 항상 자동, Global Tables는 리전 간 복제라 별개 개념)는 애초에
 * "그룹에 넣었는지" 물어볼 설정 자체가 없어서 뺐다 — 영구적인 제외다.
 */
export const MULTI_AZ_TOGGLE_DATA_TYPES: ComponentType[] = ["DB_PRIMARY", "DB_REPLICA", "REDSHIFT", "OPENSEARCH"];

/**
 * SEC-003(KMS 암호화 연결 여부)을 적용할 수 있는 타입 — "저장 시 암호화가 선택사항(opt-in)인"
 * 서비스만 넣었다. Aurora(2026-02부터 항상 암호화), DynamoDB(항상 암호화), Redshift(2025년부터
 * 새로 만들면 항상 암호화), S3(2023-01부터 항상 암호화)는 전부 기본적으로 자동 암호화되는
 * 서비스로 바뀌어서, "KMS가 연결 안 돼 있다"가 "암호화 안 됨"을 뜻하지 않는다 — 영구적인 제외다.
 * RDS/OpenSearch/DocumentDB는 지금도 암호화를 사용자가 직접 켜야 한다(안 켜면 진짜 평문 저장).
 */
export const OPT_IN_ENCRYPTION_DATA_TYPES: ComponentType[] = [
  "DB_PRIMARY",
  "DB_REPLICA",
  "OPENSEARCH",
  "DOCUMENT_DB",
  "DOCUMENT_DB_REPLICA",
];

/**
 * 14단계: IAM 권한이 실제로 호출을 통제하는 "AWS API 기반" 서비스만 넣었다. RDS/Aurora 같은
 * DB 연결은 기본적으로 DB 계정(+ 비밀번호)과 보안 그룹으로 통제되고, IAM이 관여하는 건 선택
 * 기능인 IAM 데이터베이스 인증을 켠 경우뿐이다 — 그래서 DB_PRIMARY/DB_REPLICA/AURORA 등은
 * 일부러 뺐다. 여기 포함된 타입으로 가는 선만 "IAM 권한 없음"의 영향을 받는다(컴퓨트→DB 선은
 * IAM 권한과 무관하게 항상 그대로 흐른다).
 *
 * 18단계: "IAM이 막는 대상이 이게 다인가" 재검토 — 공식 문서 기준으로 "IAM 출입증 외에 다른
 * 인증 수단이 전혀 없는" 서비스를 전부 다시 찾아서 9개 더 추가했다(Parameter Store/Step
 * Functions/SES/CloudWatch/Glue/Athena/EMR/SageMaker/Bedrock/Rekognition/Comprehend).
 * 반대로 Cognito/AppSync/IoT Core는 일부러 뺐다 — 이 셋은 IAM이 "유일한" 문이 아니라 ID/PW,
 * API Key, 기기 인증서 같은 다른 문도 같이 있어서, 이 역할의 IAM 권한을 막아도 그 문으로는
 * 여전히 들어갈 수 있다(= 차단 표시가 거짓이 될 수 있다). ECR/CodePipeline/CodeBuild/
 * CloudFormation/CodeDeploy/CodeCommit/X-Ray/CloudTrail도 IAM이 유일한 문은 맞지만 배포·운영
 * 시점에만 호출되는 도구라, 사용자 요청이 지나가는 트래픽 경로에는 나타나지 않아서 뺐다.
 */
export const IAM_GOVERNED_TARGET_TYPES: ComponentType[] = [
  "S3",
  "DYNAMODB",
  "SQS",
  "SNS",
  "EVENTBRIDGE",
  "KINESIS_DATA_STREAMS",
  "KINESIS_DATA_FIREHOSE",
  "KMS",
  "SECRETS_MANAGER",
  "PARAMETER_STORE",
  "STEP_FUNCTIONS",
  "SES",
  "CLOUDWATCH",
  "GLUE",
  "ATHENA",
  "EMR",
  "SAGEMAKER",
  "BEDROCK",
  "REKOGNITION",
  "COMPREHEND",
];
