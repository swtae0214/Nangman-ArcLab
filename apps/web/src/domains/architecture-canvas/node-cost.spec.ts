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
  // 1단계(A1): 처리 능력(serviceRateRps)을 일부러 비워둔 비용 전용 프리셋 — 시뮬레이션 capacity와
  // 분리됐는지 확인하는 테스트에 쓴다.
  {
    code: "aurora-r6g-large",
    componentType: "AURORA",
    displayName: "Aurora db.r6g.large",
    monthlyCostUsd: 200,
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

  it("monthlyCostUsd는 항상 components의 subtotalUsd 합과 같다(1단계 커널 일반화)", () => {
    const nodes = [node("web1", "WEB_SERVER", { label: "Web", presetCode: "ec2-t3-medium", instanceCount: 2 })];
    const summary = summarizeArchitectureCost(nodes, PRESETS);
    const line = summary.lines[0]!;

    expect(line.components).toEqual([{ label: "인스턴스-시간", quantity: 2, unitCostUsd: 30, subtotalUsd: 60 }]);
    expect(line.monthlyCostUsd).toBe(60);
  });
});

/**
 * 2단계 후속: "비용에 영향을 주는 주요 가정" — 코드가 실제로 반영한 것만 담아야 하므로, CDN/ALB가
 * 캔버스에 없거나 아직 계산되지 않았을 때는 비어 있어야 하고, ALB는 무료 제공량 로직이 없으니
 * 어떤 경우에도 그 문구가 섞여 들어가면 안 된다.
 */
describe("summarizeArchitectureCost — 2단계 후속: 비용에 영향을 주는 주요 가정", () => {
  it("CDN이 계산되면 CloudFront 무료 구간 가정을 포함한다", () => {
    const nodes = [node("cdn1", "CDN")];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["cdn1", 100]]));

    expect(summary.costAssumptions.map((a) => a.label)).toContain("CloudFront");
  });

  it("CDN도 ALB도 없으면 가정 목록이 비어 있다", () => {
    const nodes = [node("web1", "WEB_SERVER", { label: "Web", presetCode: "ec2-t3-medium" })];
    const summary = summarizeArchitectureCost(nodes, PRESETS);

    expect(summary.costAssumptions).toEqual([]);
  });

  it("ALB 연결당 요청 수를 직접 지정하면 ALB 기본값 가정은 빠진다", () => {
    const nodes = [node("alb1", "LOAD_BALANCER", { label: "ALB", albRequestsPerConnection: 500 })];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["alb1", 100]]));

    expect(summary.costAssumptions.map((a) => a.label)).not.toContain("ALB");
  });

  it("ALB 연결당 요청 수를 안 정하면 ALB 기본값 가정을 포함한다", () => {
    const nodes = [node("alb1", "LOAD_BALANCER")];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["alb1", 100]]));

    expect(summary.costAssumptions.map((a) => a.label)).toContain("ALB");
  });

  it("ALB 무료 제공량 가정은 어떤 경우에도 포함하지 않는다(코드에 해당 로직이 없음)", () => {
    const nodes = [node("alb1", "LOAD_BALANCER")];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["alb1", 100]]));

    expect(summary.costAssumptions.some((a) => a.note.includes("무료"))).toBe(false);
  });
});

describe("summarizeArchitectureCost — 1단계(A1): Aurora/DocumentDB/Redshift/OpenSearch", () => {
  it("A1 타입은 프리셋을 고르면 계산되고, 스토리지/IOPS/백업 미반영 안내가 붙는다", () => {
    const summary = summarizeArchitectureCost([node("aurora1", "AURORA", { label: "Aurora", presetCode: "aurora-r6g-large" })], PRESETS);
    const line = summary.lines[0]!;

    expect(line.monthlyCostUsd).toBe(200);
    expect(line.unresolvedReason).toBeUndefined();
    expect(line.excludedItemsNote).toContain("스토리지");
  });

  it("A1 타입도 프리셋을 안 고르면 다른 PRESET_SELECTABLE_TYPES와 똑같이 needs-preset이다", () => {
    const summary = summarizeArchitectureCost([node("aurora1", "AURORA")], PRESETS);
    expect(summary.lines[0]!.unresolvedReason).toBe("needs-preset");
  });
});

describe("summarizeArchitectureCost — 2단계: FARGATE", () => {
  it("vCPU·메모리를 고르면 vCPU-시간/GB-시간 두 구성요소로 계산되고, 퍼블릭 IPv4·임시 스토리지 미반영 안내가 붙는다", () => {
    const summary = summarizeArchitectureCost(
      [node("fg1", "FARGATE", { label: "Fargate", fargateVcpu: 1, fargateMemoryGb: 2, instanceCount: 2 })],
      PRESETS,
    );
    const line = summary.lines[0]!;

    expect(line.unresolvedReason).toBeUndefined();
    expect(line.components).toHaveLength(2);
    expect(line.components!.map((component) => component.label)).toEqual(["vCPU-시간", "GB-시간"]);
    expect(line.monthlyCostUsd).toBeCloseTo(line.components!.reduce((sum, component) => sum + component.subtotalUsd, 0), 5);
    expect(line.excludedItemsNote).toContain("퍼블릭 IPv4");
  });

  it("vCPU나 메모리를 아직 안 골랐으면 needs-input이다", () => {
    const summary = summarizeArchitectureCost([node("fg1", "FARGATE")], PRESETS);
    expect(summary.lines[0]!.unresolvedReason).toBe("needs-input");
  });

  it("ECS(costFree)와 FARGATE가 같이 있어도 이중계산되지 않는다 — 총합은 FARGATE 비용만큼만 늘어난다", () => {
    const fargateOnly = summarizeArchitectureCost(
      [node("fg1", "FARGATE", { label: "Fargate", fargateVcpu: 1, fargateMemoryGb: 2 })],
      PRESETS,
    );
    const ecsPlusFargate = summarizeArchitectureCost(
      [node("ecs1", "ECS"), node("fg1", "FARGATE", { label: "Fargate", fargateVcpu: 1, fargateMemoryGb: 2 })],
      PRESETS,
    );

    expect(ecsPlusFargate.totalMonthlyCostUsd).toBe(fargateOnly.totalMonthlyCostUsd);
    const ecsLine = ecsPlusFargate.lines.find((line) => line.nodeId === "ecs1")!;
    expect(ecsLine.costFree).toBe(true);
    expect(ecsLine.monthlyCostUsd).toBeUndefined();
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
