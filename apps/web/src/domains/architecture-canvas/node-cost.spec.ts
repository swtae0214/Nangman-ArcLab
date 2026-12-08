import type { ComponentPresetCatalogItem } from "@nangman/shared-types";
import { describe, expect, it } from "vitest";
import { summarizeArchitectureCost } from "./node-cost";
import type { FlowNode } from "./types";

function node(id: string, type: FlowNode["type"], data: FlowNode["data"] = { label: id }): FlowNode {
  return { id, type, position: { x: 0, y: 0 }, data };
}

const PRESETS: ComponentPresetCatalogItem[] = [
  {
    code: "ec2-t3-medium",
    componentType: "WEB_SERVER",
    displayName: "EC2 t3.medium",
    serviceRateRps: 150,
    monthlyCostUsd: 30,
    sourceNote: "",
  },
];

describe("summarizeArchitectureCost — 0단계 회귀 테스트", () => {
  it("기존 6개 타입(WEB_SERVER/DB_PRIMARY/DB_REPLICA/CACHE/LOAD_BALANCER/CDN)만 있으면 결과가 그대로다", () => {
    const nodes = [node("web1", "WEB_SERVER", { label: "Web", presetCode: "ec2-t3-medium", instanceCount: 2 })];
    const summary = summarizeArchitectureCost(nodes, PRESETS);

    expect(summary.lines).toHaveLength(1);
    expect(summary.totalMonthlyCostUsd).toBe(60);
    expect(summary.resolvedCount).toBe(1);
    expect(summary.eligibleCount).toBe(1);
    expect(summary.isLowerBound).toBe(false);
    expect(summary.lines[0]!.costFree).toBeUndefined();
  });
});

describe("summarizeArchitectureCost — 0단계: costFree 분류", () => {
  it("costFree 타입(VPC)은 lines에 들어가지만 eligibleCount·총합·막대에서는 빠진다", () => {
    const nodes = [node("vpc1", "VPC"), node("web1", "WEB_SERVER", { label: "Web", presetCode: "ec2-t3-medium" })];
    const summary = summarizeArchitectureCost(nodes, PRESETS);

    expect(summary.lines).toHaveLength(2);
    expect(summary.eligibleCount).toBe(1);
    expect(summary.resolvedCount).toBe(1);
    expect(summary.totalMonthlyCostUsd).toBe(30);

    const vpcLine = summary.lines.find((line) => line.nodeId === "vpc1")!;
    expect(vpcLine.costFree).toBe(true);
    expect(vpcLine.monthlyCostUsd).toBeUndefined();
  });

  it("ECS는 costFree지만 전용 안내 문구(하위 컴퓨트에서 계산)를 받는다", () => {
    const summary = summarizeArchitectureCost([node("ecs1", "ECS")], PRESETS);
    const ecsLine = summary.lines[0]!;
    expect(ecsLine.costFree).toBe(true);
    expect(ecsLine.costFreeNote).toContain("하위 컴퓨트");
  });
});

describe("summarizeArchitectureCost — 0단계: 미지원 타입", () => {
  it("COST_RELEVANT_TYPES에 없는 타입(LAMBDA)은 조용히 빠지지 않고 not-supported로 표시되며 하한값이 켜진다", () => {
    const summary = summarizeArchitectureCost([node("fn1", "LAMBDA")], PRESETS);

    expect(summary.lines).toHaveLength(1);
    expect(summary.eligibleCount).toBe(1);
    expect(summary.resolvedCount).toBe(0);
    expect(summary.lines[0]!.unresolvedReason).toBe("not-supported");
    expect(summary.isLowerBound).toBe(true);
    expect(summary.totalMonthlyCostUsd).toBe(0);
  });
});
