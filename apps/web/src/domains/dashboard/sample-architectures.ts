import type { ArchitectureGraph } from "@nangman/shared-types";

export interface SampleArchitecture {
  /** "샘플 " 접두사는 isSampleDesign()이 샘플 여부를 판단하는 기준이라, 이름을 바꾸면 안 된다. */
  name: string;
  description: string;
  graph: ArchitectureGraph;
}

/**
 * 간단한 샘플 3종 — 실제 ComponentType/GraphNode 스키마를 그대로 따른다(presetCode는 일부러
 * 비워뒀다: 사용자가 캔버스에서 직접 프리셋을 고르게 하기 위해서다. VPC/Subnet/ASG 같은 물리적
 * 그룹 중첩은 넣지 않은 평평한(flat) 구조로만 구성해서, 포함 관계(parentId) 버그 위험을 줄였다 —
 * "3-Tier 치고 단순하다"는 지적이 있으면 다음 단계에서 그룹을 추가하면 된다(판단 — 내일 리뷰 필요).
 */
export const SAMPLE_ARCHITECTURES: readonly SampleArchitecture[] = [
  {
    name: "샘플 3-Tier 웹 서비스",
    description: "CDN · ALB · 웹 서버 · 캐시 · DB",
    graph: {
      nodes: [
        { id: "user", type: "USER", position: { x: 0, y: 160 }, data: { label: "사용자" } },
        { id: "cdn", type: "CDN", position: { x: 220, y: 160 }, data: { label: "CDN" } },
        { id: "alb", type: "LOAD_BALANCER", position: { x: 440, y: 160 }, data: { label: "로드밸런서" } },
        { id: "web1", type: "WEB_SERVER", position: { x: 660, y: 60 }, data: { label: "웹 서버 1" } },
        { id: "web2", type: "WEB_SERVER", position: { x: 660, y: 260 }, data: { label: "웹 서버 2" } },
        { id: "cache", type: "CACHE", position: { x: 880, y: 0 }, data: { label: "캐시" } },
        { id: "db", type: "DB_PRIMARY", position: { x: 880, y: 160 }, data: { label: "DB Primary" } },
        { id: "db-replica", type: "DB_REPLICA", position: { x: 880, y: 320 }, data: { label: "DB Replica" } },
      ],
      edges: [
        { id: "e1", source: "user", target: "cdn" },
        { id: "e2", source: "cdn", target: "alb" },
        { id: "e3", source: "alb", target: "web1" },
        { id: "e4", source: "alb", target: "web2" },
        { id: "e5", source: "web1", target: "cache" },
        { id: "e6", source: "web1", target: "db" },
        { id: "e7", source: "web2", target: "db" },
        { id: "e8", source: "db", target: "db-replica", trafficKindOverride: "replication" },
      ],
    },
  },
  {
    name: "샘플 서버리스 API",
    description: "API Gateway · Lambda · DynamoDB",
    graph: {
      nodes: [
        { id: "user", type: "USER", position: { x: 0, y: 80 }, data: { label: "사용자" } },
        { id: "api", type: "API_GATEWAY", position: { x: 240, y: 80 }, data: { label: "API Gateway" } },
        { id: "lambda", type: "LAMBDA", position: { x: 480, y: 80 }, data: { label: "Lambda" } },
        { id: "dynamo", type: "DYNAMODB", position: { x: 720, y: 80 }, data: { label: "DynamoDB" } },
      ],
      edges: [
        { id: "e1", source: "user", target: "api" },
        { id: "e2", source: "api", target: "lambda" },
        { id: "e3", source: "lambda", target: "dynamo" },
      ],
    },
  },
  {
    name: "샘플 컨테이너 서비스",
    description: "ALB · ECS Fargate · RDS",
    graph: {
      nodes: [
        { id: "user", type: "USER", position: { x: 0, y: 80 }, data: { label: "사용자" } },
        { id: "alb", type: "LOAD_BALANCER", position: { x: 220, y: 80 }, data: { label: "로드밸런서" } },
        { id: "fargate", type: "FARGATE", position: { x: 440, y: 80 }, data: { label: "Fargate 서비스" } },
        { id: "db", type: "DB_PRIMARY", position: { x: 680, y: 80 }, data: { label: "RDS" } },
      ],
      edges: [
        { id: "e1", source: "user", target: "alb" },
        { id: "e2", source: "alb", target: "fargate" },
        { id: "e3", source: "fargate", target: "db" },
      ],
    },
  },
] as const;
