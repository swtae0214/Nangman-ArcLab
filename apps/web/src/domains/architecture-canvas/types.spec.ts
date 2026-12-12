import type { ArchitectureGraph, GraphNode } from "@nangman/shared-types";
import { describe, expect, it } from "vitest";
import { flowToGraph, graphToFlow } from "./types";

function node(id: string, type: GraphNode["type"], overrides: Partial<GraphNode["data"]> = {}): GraphNode {
  return { id, type, position: { x: 0, y: 0 }, data: { label: id, ...overrides } };
}

/**
 * graphToFlow(불러오기)/flowToGraph(저장하기)가 node.data의 필드를 하나라도 매핑 목록에서
 * 빠뜨리면, 저장 → 새로고침 왕복에서 그 값이 조용히 사라진다 — FARGATE의 vCPU/메모리가 이렇게
 * 빠져 있던 걸 발견해서 고쳤다(2026-12-09). 재발을 막기 위해 "저장 후 불러온 값이 원래 값과
 * 같다"를 왕복 테스트로 고정해둔다.
 */
describe("graphToFlow/flowToGraph 왕복", () => {
  it("FARGATE의 vCPU/메모리가 저장 후 불러오기 왕복에서 유지된다", () => {
    const graph: ArchitectureGraph = {
      nodes: [node("fg1", "FARGATE", { fargateVcpu: 1, fargateMemoryGb: 2, instanceCount: 3 })],
      edges: [],
    };

    const { nodes, edges } = graphToFlow(graph);
    expect(nodes[0]!.data.fargateVcpu).toBe(1);
    expect(nodes[0]!.data.fargateMemoryGb).toBe(2);

    const roundTripped = flowToGraph(nodes, edges);
    expect(roundTripped.nodes[0]!.data.fargateVcpu).toBe(1);
    expect(roundTripped.nodes[0]!.data.fargateMemoryGb).toBe(2);
  });

  it("NAT_GATEWAY의 natAvgPayloadKbPerCall이 저장 후 불러오기 왕복에서 유지된다", () => {
    const graph: ArchitectureGraph = {
      nodes: [node("nat1", "NAT_GATEWAY", { natAvgPayloadKbPerCall: 10 })],
      edges: [],
    };

    const { nodes, edges } = graphToFlow(graph);
    expect(nodes[0]!.data.natAvgPayloadKbPerCall).toBe(10);

    const roundTripped = flowToGraph(nodes, edges);
    expect(roundTripped.nodes[0]!.data.natAvgPayloadKbPerCall).toBe(10);
  });

  it("LAMBDA의 메모리/평균 실행 시간/아키텍처가 저장 후 불러오기 왕복에서 유지된다", () => {
    const graph: ArchitectureGraph = {
      nodes: [node("fn1", "LAMBDA", { lambdaMemoryMb: 256, lambdaAvgDurationMs: 50, lambdaArchitecture: "arm64" })],
      edges: [],
    };

    const { nodes, edges } = graphToFlow(graph);
    expect(nodes[0]!.data.lambdaMemoryMb).toBe(256);
    expect(nodes[0]!.data.lambdaAvgDurationMs).toBe(50);
    expect(nodes[0]!.data.lambdaArchitecture).toBe("arm64");

    const roundTripped = flowToGraph(nodes, edges);
    expect(roundTripped.nodes[0]!.data.lambdaMemoryMb).toBe(256);
    expect(roundTripped.nodes[0]!.data.lambdaAvgDurationMs).toBe(50);
    expect(roundTripped.nodes[0]!.data.lambdaArchitecture).toBe("arm64");
  });
});
