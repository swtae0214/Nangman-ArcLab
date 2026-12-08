import type { GraphNode } from "@nangman/shared-types";
import { describe, expect, it } from "vitest";
import { COMPONENT_META } from "./component-meta";
import { findGroupAt, sanitizeStaleGroupChildren } from "./containment";
import type { FlowNode } from "./types";

function graphNode(id: string, type: GraphNode["type"], overrides: Partial<GraphNode> = {}): GraphNode {
  return { id, type, position: { x: 0, y: 0 }, data: { label: id }, ...overrides };
}

describe("component-meta — FARGATE는 더 이상 그룹이 아니다(2단계)", () => {
  it("isGroup이 false라 캔버스 드롭 시 Fargate 안으로는 들어가지 않는다", () => {
    expect(COMPONENT_META.FARGATE.isGroup).toBe(false);

    const fargate: FlowNode = { id: "fg1", type: "FARGATE", position: { x: 0, y: 0 }, width: 360, height: 220, data: { label: "Fargate" } };
    // findGroupAt은 isGroup인 노드만 후보로 본다 — Fargate 영역 안의 좌표를 줘도 더는 걸리지 않는다.
    expect(findGroupAt([fargate], 50, 50)).toBeUndefined();
  });
});

describe("sanitizeStaleGroupChildren", () => {
  it("Fargate 밑 자식을 가장 가까운 진짜 그룹 조상(VPC)으로 절대좌표 환산해서 옮긴다", () => {
    const nodes: GraphNode[] = [
      graphNode("vpc1", "VPC", { position: { x: 100, y: 100 } }),
      graphNode("fg1", "FARGATE", { position: { x: 20, y: 20 }, parentId: "vpc1", width: 360, height: 220 }),
      graphNode("web1", "WEB_SERVER", { position: { x: 5, y: 5 }, parentId: "fg1" }),
    ];

    const result = sanitizeStaleGroupChildren(nodes);
    const web1 = result.find((node) => node.id === "web1")!;

    // web1의 원래 절대좌표 = vpc1(100,100) + fg1(20,20) + web1(5,5) = (125,125).
    // 새 부모 vpc1의 절대좌표는 (100,100)이므로, 상대좌표는 (25,25)가 돼야 한다.
    expect(web1.parentId).toBe("vpc1");
    expect(web1.position).toEqual({ x: 25, y: 25 });
  });

  it("진짜 그룹 조상이 전혀 없으면(최상위 Fargate) parentId를 지우고 절대좌표를 그대로 쓴다", () => {
    const nodes: GraphNode[] = [
      graphNode("fg1", "FARGATE", { position: { x: 20, y: 20 } }),
      graphNode("web1", "WEB_SERVER", { position: { x: 5, y: 5 }, parentId: "fg1" }),
    ];

    const result = sanitizeStaleGroupChildren(nodes);
    const web1 = result.find((node) => node.id === "web1")!;

    expect(web1.parentId).toBeUndefined();
    expect(web1.position).toEqual({ x: 25, y: 25 });
  });

  it("더 이상 그룹이 아닌 노드 자신에게 남아있던 width/height는 지운다 — 다음 로드 때 리프 기본 크기로 돌아간다", () => {
    const nodes: GraphNode[] = [graphNode("fg1", "FARGATE", { width: 360, height: 220 })];
    const result = sanitizeStaleGroupChildren(nodes);

    expect(result[0]!.width).toBeUndefined();
    expect(result[0]!.height).toBeUndefined();
  });

  it("Fargate가 이중으로 겹쳐 있어도(Fargate 안에 Fargate) 맨 밑 자식은 그 바깥의 진짜 그룹까지 거슬러 올라간다", () => {
    const nodes: GraphNode[] = [
      graphNode("vpc1", "VPC", { position: { x: 100, y: 100 } }),
      graphNode("fg1", "FARGATE", { position: { x: 10, y: 10 }, parentId: "vpc1" }),
      graphNode("fg2", "FARGATE", { position: { x: 10, y: 10 }, parentId: "fg1" }),
      graphNode("web1", "WEB_SERVER", { position: { x: 5, y: 5 }, parentId: "fg2" }),
    ];

    const result = sanitizeStaleGroupChildren(nodes);
    const web1 = result.find((node) => node.id === "web1")!;

    // 절대좌표 = 100+10+10+5 = 125, 새 부모(vpc1) 절대좌표 = 100 → 상대좌표 25.
    expect(web1.parentId).toBe("vpc1");
    expect(web1.position).toEqual({ x: 25, y: 25 });
  });

  it("진짜 그룹(VPC) 밑 자식은 그대로 둔다 — 정상 데이터에 손대지 않는다", () => {
    const nodes: GraphNode[] = [
      graphNode("vpc1", "VPC", { position: { x: 100, y: 100 } }),
      graphNode("web1", "WEB_SERVER", { position: { x: 5, y: 5 }, parentId: "vpc1" }),
    ];

    const result = sanitizeStaleGroupChildren(nodes);
    expect(result).toEqual(nodes);
  });
});
