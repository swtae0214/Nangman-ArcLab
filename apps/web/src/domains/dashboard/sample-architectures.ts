import type { ArchitectureGraph } from "@nangman/shared-types";

export interface SampleArchitecture {
  /** "샘플 " 접두사는 isSampleDesign()이 샘플 여부를 판단하는 기준이라, 이름을 바꾸면 안 된다. */
  name: string;
  description: string;
  graph: ArchitectureGraph;
}

/**
 * 샘플 3종 — 전부 검증 패널의 모든 규칙(SPOF/Multi-AZ/ASG·AZ 분산/DB 복제본/WAF/KMS 등)을
 * 통과하도록 그렸다(성우 요청, 2026-12-22) — "샘플을 눌러보니 바로 경고가 뜬다"는 첫인상을
 * 피하기 위해서다. 단일 로드밸런서/API Gateway/컴퓨트 뒤에 CDN·WAF 같은 "곁가지" 노드 하나라도
 * 달리면 그 진입점 자체가 SPOF-001의 절단점으로 잡히는 걸 실제로 확인해서(직접 작성한 규칙
 * 평가 스크립트로 검증), 진입점과 컴퓨트 계층을 전부 2중화했다 — 하나만 지워도 나머지 경로로
 * 요청이 간다.
 *
 * 좌표 주의: 이 캔버스(React Flow)는 parentId가 있는 자식 노드의 position을 "부모 기준 상대좌표"로
 * 다룬다(containment.ts의 absolutePosition 참고) — 절대좌표를 그대로 넣으면 자식이 부모 박스
 * 밖으로 멀리 튕겨나가 다른 노드와 겹친다(첫 버전에서 실제로 겪은 버그). 그래서 parentId가 있는
 * 노드는 항상 부모 박스 왼쪽위 모서리를 (0,0)으로 보는 좌표를 쓰고, 그룹 박스는 자식이 실제로
 * 들어갈 만큼 width/height를 명시했다.
 *
 * 네트워크 경계 상자(성우 요청, 2026-12-22): VPC 기반 샘플(3-Tier/컨테이너 서비스)은
 * AWS Cloud > VPC > Availability Zone > Public/Private Subnet까지 전부 그렸다 — 로드밸런서는
 * Public Subnet에, 웹 서버/Fargate는 Private Subnet에 둬서 SEC-001(데이터 저장소의 Public
 * Subnet 노출 금지)과도 자연스럽게 맞는다. 서버리스 API 샘플은 API Gateway/Lambda/DynamoDB가
 * 원래 VPC에 안 속하는 완전관리형 서비스라 억지로 VPC를 씌우지 않았다.
 */
export const SAMPLE_ARCHITECTURES: readonly SampleArchitecture[] = [
  {
    name: "샘플 3-Tier 웹 서비스",
    description: "CDN · WAF · 로드밸런서 2대 · 웹 서버 2대(AZ 분산) · 캐시 · DB(Multi-AZ, 복제본, KMS)",
    graph: {
      nodes: [
        { id: "user", type: "USER", position: { x: 0, y: 300 }, data: { label: "사용자" } },
        { id: "cdn", type: "CDN", position: { x: 160, y: 300 }, data: { label: "CDN" } },
        { id: "waf", type: "WAF", position: { x: 320, y: 300 }, data: { label: "WAF" } },
        {
          id: "aws_cloud",
          type: "AWS_CLOUD",
          position: { x: 400, y: 0 },
          width: 510,
          height: 580,
          data: { label: "AWS Cloud" },
        },
        {
          id: "vpc",
          type: "VPC",
          position: { x: 30, y: 40 },
          parentId: "aws_cloud",
          width: 450,
          height: 510,
          data: { label: "VPC" },
        },
        {
          id: "az1",
          type: "AVAILABILITY_ZONE",
          position: { x: 20, y: 20 },
          parentId: "vpc",
          width: 190,
          height: 320,
          data: { label: "AZ-a" },
        },
        {
          id: "pubsub1",
          type: "PUBLIC_SUBNET",
          position: { x: 20, y: 20 },
          parentId: "az1",
          width: 150,
          height: 130,
          data: { label: "Public Subnet" },
        },
        { id: "alb1", type: "LOAD_BALANCER", position: { x: 20, y: 20 }, parentId: "pubsub1", data: { label: "로드밸런서 1" } },
        {
          id: "privsub1",
          type: "PRIVATE_SUBNET",
          position: { x: 20, y: 170 },
          parentId: "az1",
          width: 150,
          height: 130,
          data: { label: "Private Subnet" },
        },
        {
          id: "web1",
          type: "WEB_SERVER",
          position: { x: 20, y: 20 },
          parentId: "privsub1",
          logicalGroupId: "asg",
          data: { label: "웹 서버 1" },
        },
        {
          id: "az2",
          type: "AVAILABILITY_ZONE",
          position: { x: 230, y: 20 },
          parentId: "vpc",
          width: 190,
          height: 320,
          data: { label: "AZ-b" },
        },
        {
          id: "pubsub2",
          type: "PUBLIC_SUBNET",
          position: { x: 20, y: 20 },
          parentId: "az2",
          width: 150,
          height: 130,
          data: { label: "Public Subnet" },
        },
        { id: "alb2", type: "LOAD_BALANCER", position: { x: 20, y: 20 }, parentId: "pubsub2", data: { label: "로드밸런서 2" } },
        {
          id: "privsub2",
          type: "PRIVATE_SUBNET",
          position: { x: 20, y: 170 },
          parentId: "az2",
          width: 150,
          height: 130,
          data: { label: "Private Subnet" },
        },
        {
          id: "web2",
          type: "WEB_SERVER",
          position: { x: 20, y: 20 },
          parentId: "privsub2",
          logicalGroupId: "asg",
          data: { label: "웹 서버 2" },
        },
        {
          id: "asg",
          type: "AUTO_SCALING_GROUP",
          position: { x: 900, y: 900 },
          data: { label: "Auto Scaling Group" },
        },
        {
          id: "multiaz_group",
          type: "MULTI_AZ_GROUP",
          position: { x: 20, y: 360 },
          parentId: "vpc",
          width: 410,
          height: 130,
          data: { label: "Multi-AZ 그룹" },
        },
        { id: "cache", type: "CACHE", position: { x: 20, y: 20 }, parentId: "multiaz_group", data: { label: "캐시" } },
        { id: "db", type: "DB_PRIMARY", position: { x: 150, y: 20 }, parentId: "multiaz_group", data: { label: "DB Primary" } },
        {
          id: "db-replica",
          type: "DB_REPLICA",
          position: { x: 280, y: 20 },
          parentId: "multiaz_group",
          data: { label: "DB Replica" },
        },
        { id: "kms", type: "KMS", position: { x: 950, y: 300 }, data: { label: "KMS" } },
      ],
      edges: [
        { id: "e1", source: "user", target: "cdn" },
        { id: "e2", source: "cdn", target: "waf" },
        { id: "e3", source: "waf", target: "alb1" },
        { id: "e4", source: "waf", target: "alb2" },
        { id: "e5", source: "alb1", target: "web1" },
        { id: "e6", source: "alb1", target: "web2" },
        { id: "e7", source: "alb2", target: "web1" },
        { id: "e8", source: "alb2", target: "web2" },
        { id: "e9", source: "web1", target: "cache" },
        { id: "e10", source: "web2", target: "cache" },
        { id: "e11", source: "web1", target: "db" },
        { id: "e12", source: "web2", target: "db" },
        { id: "e11b", source: "web1", target: "db-replica" },
        { id: "e12b", source: "web2", target: "db-replica" },
        { id: "e13", source: "db", target: "db-replica", trafficKindOverride: "replication" },
        { id: "e14", source: "db", target: "kms" },
        { id: "e15", source: "db-replica", target: "kms" },
      ],
    },
  },
  {
    name: "샘플 서버리스 API",
    description: "WAF · API Gateway 2대 · Lambda 2개 · DynamoDB",
    graph: {
      nodes: [
        { id: "user", type: "USER", position: { x: 0, y: 160 }, data: { label: "사용자" } },
        { id: "api1", type: "API_GATEWAY", position: { x: 240, y: 60 }, data: { label: "API Gateway 1" } },
        { id: "api2", type: "API_GATEWAY", position: { x: 240, y: 260 }, data: { label: "API Gateway 2" } },
        { id: "waf", type: "WAF", position: { x: 240, y: 400 }, data: { label: "WAF" } },
        { id: "lambda1", type: "LAMBDA", position: { x: 480, y: 60 }, data: { label: "Lambda 1" } },
        { id: "lambda2", type: "LAMBDA", position: { x: 480, y: 260 }, data: { label: "Lambda 2" } },
        { id: "dynamo", type: "DYNAMODB", position: { x: 720, y: 160 }, data: { label: "DynamoDB" } },
      ],
      edges: [
        { id: "e1", source: "user", target: "api1" },
        { id: "e2", source: "user", target: "api2" },
        { id: "e3", source: "waf", target: "api1" },
        { id: "e4", source: "waf", target: "api2" },
        { id: "e5", source: "api1", target: "lambda1" },
        { id: "e6", source: "api1", target: "lambda2" },
        { id: "e7", source: "api2", target: "lambda1" },
        { id: "e8", source: "api2", target: "lambda2" },
        { id: "e9", source: "lambda1", target: "dynamo" },
        { id: "e10", source: "lambda2", target: "dynamo" },
      ],
    },
  },
  {
    name: "샘플 컨테이너 서비스",
    description: "WAF · 로드밸런서 2대 · Fargate 태스크 2개(AZ 분산) · RDS(Multi-AZ, 읽기 복제본, KMS)",
    graph: {
      nodes: [
        { id: "user", type: "USER", position: { x: 0, y: 300 }, data: { label: "사용자" } },
        { id: "waf", type: "WAF", position: { x: 0, y: 480 }, data: { label: "WAF" } },
        {
          id: "aws_cloud",
          type: "AWS_CLOUD",
          position: { x: 400, y: 0 },
          width: 510,
          height: 580,
          data: { label: "AWS Cloud" },
        },
        {
          id: "vpc",
          type: "VPC",
          position: { x: 30, y: 40 },
          parentId: "aws_cloud",
          width: 450,
          height: 510,
          data: { label: "VPC" },
        },
        {
          id: "az1",
          type: "AVAILABILITY_ZONE",
          position: { x: 20, y: 20 },
          parentId: "vpc",
          width: 190,
          height: 320,
          data: { label: "AZ-a" },
        },
        {
          id: "pubsub1",
          type: "PUBLIC_SUBNET",
          position: { x: 20, y: 20 },
          parentId: "az1",
          width: 150,
          height: 130,
          data: { label: "Public Subnet" },
        },
        { id: "alb1", type: "LOAD_BALANCER", position: { x: 20, y: 20 }, parentId: "pubsub1", data: { label: "로드밸런서 1" } },
        {
          id: "privsub1",
          type: "PRIVATE_SUBNET",
          position: { x: 20, y: 170 },
          parentId: "az1",
          width: 150,
          height: 130,
          data: { label: "Private Subnet" },
        },
        {
          id: "fargate1",
          type: "FARGATE",
          position: { x: 20, y: 20 },
          parentId: "privsub1",
          logicalGroupId: "ecs",
          data: { label: "Fargate 태스크 1" },
        },
        {
          id: "az2",
          type: "AVAILABILITY_ZONE",
          position: { x: 230, y: 20 },
          parentId: "vpc",
          width: 190,
          height: 320,
          data: { label: "AZ-b" },
        },
        {
          id: "pubsub2",
          type: "PUBLIC_SUBNET",
          position: { x: 20, y: 20 },
          parentId: "az2",
          width: 150,
          height: 130,
          data: { label: "Public Subnet" },
        },
        { id: "alb2", type: "LOAD_BALANCER", position: { x: 20, y: 20 }, parentId: "pubsub2", data: { label: "로드밸런서 2" } },
        {
          id: "privsub2",
          type: "PRIVATE_SUBNET",
          position: { x: 20, y: 170 },
          parentId: "az2",
          width: 150,
          height: 130,
          data: { label: "Private Subnet" },
        },
        {
          id: "fargate2",
          type: "FARGATE",
          position: { x: 20, y: 20 },
          parentId: "privsub2",
          logicalGroupId: "ecs",
          data: { label: "Fargate 태스크 2" },
        },
        { id: "ecs", type: "ECS_SERVICE", position: { x: 900, y: 900 }, data: { label: "ECS 서비스" } },
        {
          id: "multiaz_group",
          type: "MULTI_AZ_GROUP",
          position: { x: 20, y: 360 },
          parentId: "vpc",
          width: 280,
          height: 130,
          data: { label: "Multi-AZ 그룹" },
        },
        { id: "db", type: "DB_PRIMARY", position: { x: 20, y: 20 }, parentId: "multiaz_group", data: { label: "RDS" } },
        {
          id: "db-replica",
          type: "DB_REPLICA",
          position: { x: 150, y: 20 },
          parentId: "multiaz_group",
          data: { label: "RDS 읽기 복제본" },
        },
        { id: "kms", type: "KMS", position: { x: 950, y: 300 }, data: { label: "KMS" } },
      ],
      edges: [
        { id: "e1", source: "user", target: "alb1" },
        { id: "e2", source: "user", target: "alb2" },
        { id: "e3", source: "waf", target: "alb1" },
        { id: "e4", source: "waf", target: "alb2" },
        { id: "e5", source: "alb1", target: "fargate1" },
        { id: "e6", source: "alb1", target: "fargate2" },
        { id: "e7", source: "alb2", target: "fargate1" },
        { id: "e8", source: "alb2", target: "fargate2" },
        { id: "e9", source: "fargate1", target: "db" },
        { id: "e10", source: "fargate2", target: "db" },
        { id: "e11", source: "fargate1", target: "db-replica" },
        { id: "e12", source: "fargate2", target: "db-replica" },
        { id: "e13", source: "db", target: "db-replica", trafficKindOverride: "replication" },
        { id: "e14", source: "db", target: "kms" },
        { id: "e15", source: "db-replica", target: "kms" },
      ],
    },
  },
] as const;
