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
 * 어떤 경우에도 그 문구가 섞여 들어가면 안 된다. 성우 결정(2026-12-11): CDN/Lambda의 무료 제공량
 * 반영 사실은 이 요약란이 아니라 해당 줄의 isPartial/partialNote로 옮겼다(놓치기 쉬워서) — 그
 * 이동을 "CDN이 isPartial·프리티어 문구를 함께 반환한다" 테스트로 고정해둔다.
 */
describe("summarizeArchitectureCost — 2단계 후속: 비용에 영향을 주는 주요 가정", () => {
  it("CDN이 계산되면 isPartial과 프리티어 반영 문구를 함께 반환한다(요약란이 아니라 행 바로 아래)", () => {
    const nodes = [node("cdn1", "CDN")];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["cdn1", 100]]));
    const line = summary.lines[0]!;

    expect(line.isPartial).toBe(true);
    expect(line.partialNote).toContain("프리티어");
    expect(summary.isLowerBound).toBe(true);
    expect(summary.costAssumptions.map((a) => a.label)).not.toContain("CloudFront");
  });

  it("CDN에 들어오는 RPS가 0이면 프리티어 문구 대신 '트래픽 연결 없음'을 반환한다", () => {
    const nodes = [node("cdn1", "CDN")];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["cdn1", 0]]));
    const line = summary.lines[0]!;

    expect(line.isPartial).toBe(true);
    expect(line.partialNote).toContain("트래픽 연결 없음");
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
  it("vCPU·메모리를 고르면 vCPU-시간/GB-시간 두 구성요소로 계산된다(퍼블릭 IPv4·임시 스토리지 미사용 시)", () => {
    const summary = summarizeArchitectureCost(
      [node("fg1", "FARGATE", { label: "Fargate", fargateVcpu: 1, fargateMemoryGb: 2, instanceCount: 2 })],
      PRESETS,
    );
    const line = summary.lines[0]!;

    expect(line.unresolvedReason).toBeUndefined();
    expect(line.components).toHaveLength(2);
    expect(line.components!.map((component) => component.label)).toEqual(["vCPU-시간", "GB-시간"]);
    expect(line.monthlyCostUsd).toBeCloseTo(line.components!.reduce((sum, component) => sum + component.subtotalUsd, 0), 5);
  });

  it("퍼블릭 IPv4를 켜면 요금 구성요소가 추가된다", () => {
    const summary = summarizeArchitectureCost(
      [node("fg1", "FARGATE", { label: "Fargate", fargateVcpu: 1, fargateMemoryGb: 2, instanceCount: 2, fargatePublicIp: true })],
      PRESETS,
    );
    const line = summary.lines[0]!;
    expect(line.components!.map((component) => component.label)).toContain("퍼블릭 IPv4");
    expect(line.monthlyCostUsd).toBeCloseTo(line.components!.reduce((sum, component) => sum + component.subtotalUsd, 0), 5);
  });

  it("임시 스토리지를 20GB 초과로 설정하면 초과분 요금 구성요소가 추가된다", () => {
    const summary = summarizeArchitectureCost(
      [node("fg1", "FARGATE", { label: "Fargate", fargateVcpu: 1, fargateMemoryGb: 2, instanceCount: 2, fargateEphemeralStorageGb: 30 })],
      PRESETS,
    );
    const line = summary.lines[0]!;
    expect(line.components!.map((component) => component.label)).toContain("임시 스토리지 초과분");
  });

  it("임시 스토리지를 20GB 이하로 설정하면 무료라서 추가 구성요소가 없다", () => {
    const summary = summarizeArchitectureCost(
      [node("fg1", "FARGATE", { label: "Fargate", fargateVcpu: 1, fargateMemoryGb: 2, instanceCount: 2, fargateEphemeralStorageGb: 20 })],
      PRESETS,
    );
    const line = summary.lines[0]!;
    expect(line.components).toHaveLength(2);
  });

  it("vCPU나 메모리를 아직 안 골랐으면 needs-input이다", () => {
    const summary = summarizeArchitectureCost([node("fg1", "FARGATE")], PRESETS);
    expect(summary.lines[0]!.unresolvedReason).toBe("needs-input");
  });

  it("ECS_SERVICE(costFree, 논리적 그룹)와 FARGATE가 같이 있어도 이중계산되지 않는다 — 총합은 FARGATE 비용만큼만 늘어난다", () => {
    const fargateOnly = summarizeArchitectureCost(
      [node("fg1", "FARGATE", { label: "Fargate", fargateVcpu: 1, fargateMemoryGb: 2 })],
      PRESETS,
    );
    const svcPlusFargate = summarizeArchitectureCost(
      [node("svc1", "ECS_SERVICE"), node("fg1", "FARGATE", { label: "Fargate", fargateVcpu: 1, fargateMemoryGb: 2 })],
      PRESETS,
    );

    expect(svcPlusFargate.totalMonthlyCostUsd).toBe(fargateOnly.totalMonthlyCostUsd);
    const svcLine = svcPlusFargate.lines.find((line) => line.nodeId === "svc1")!;
    expect(svcLine.costFree).toBe(true);
    expect(svcLine.monthlyCostUsd).toBeUndefined();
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

  it("ECS_SERVICE(논리적 그룹)는 costFree다", () => {
    const summary = summarizeArchitectureCost([node("svc1", "ECS_SERVICE")], PRESETS);
    const svcLine = summary.lines[0]!;
    expect(svcLine.costFree).toBe(true);
  });
});

/**
 * 3단계: NAT Gateway — 시간당 고정 요금 + GB당 데이터 처리 요금. 들어오는 트래픽이 없어도(rps 0)
 * 시간당 요금만큼은 반영돼야 하고(조용히 $0이 되면 안 됨), 그 사실이 눈에 보여야 한다.
 */
describe("summarizeArchitectureCost — 3단계: NAT_GATEWAY", () => {
  it("들어오는 RPS가 있으면 시간당 요금 + 데이터 처리 요금 두 구성요소로 계산된다", () => {
    const summary = summarizeArchitectureCost([node("nat1", "NAT_GATEWAY")], PRESETS, new Map([["nat1", 100]]));
    const line = summary.lines[0]!;

    expect(line.unresolvedReason).toBeUndefined();
    expect(line.components).toHaveLength(2);
    expect(line.components!.map((component) => component.label)).toEqual(["NAT Gateway-시간", "데이터 처리(GB)"]);
    expect(line.monthlyCostUsd).toBeCloseTo(line.components!.reduce((sum, component) => sum + component.subtotalUsd, 0), 5);
    expect(line.isPartial).toBeUndefined();
  });

  it("들어오는 RPS가 0이면(연결된 엣지 없음) 시간당 요금만 반영되고 '트래픽 연결 없음' 안내가 붙는다", () => {
    const summary = summarizeArchitectureCost([node("nat1", "NAT_GATEWAY")], PRESETS, new Map([["nat1", 0]]));
    const line = summary.lines[0]!;

    expect(line.monthlyCostUsd).toBeGreaterThan(0);
    expect(line.isPartial).toBe(true);
    expect(line.partialNote).toContain("트래픽 연결 없음");
    expect(summary.isLowerBound).toBe(true);
  });

  it("rpsByNodeId 자체가 없어도(전파 정보 없음) 0으로 보고 시간당 요금만 반영한다", () => {
    const summary = summarizeArchitectureCost([node("nat1", "NAT_GATEWAY")], PRESETS);
    const line = summary.lines[0]!;

    expect(line.monthlyCostUsd).toBeGreaterThan(0);
    expect(line.isPartial).toBe(true);
  });

  it("호출당 평균 처리 바이트를 직접 지정하면 NAT 기본값 가정은 빠지고, 안 정하면 포함된다", () => {
    const withDefault = summarizeArchitectureCost([node("nat1", "NAT_GATEWAY")], PRESETS, new Map([["nat1", 100]]));
    expect(withDefault.costAssumptions.map((a) => a.label)).toContain("NAT Gateway");

    const withExplicit = summarizeArchitectureCost(
      [node("nat1", "NAT_GATEWAY", { label: "NAT", natAvgPayloadKbPerCall: 10 })],
      PRESETS,
      new Map([["nat1", 100]]),
    );
    expect(withExplicit.costAssumptions.map((a) => a.label)).not.toContain("NAT Gateway");
  });
});

/**
 * 3단계: Lambda — 요청 요금 + 실행 시간(GB-초) 요금. NAT Gateway와 달리 고정 요금이 없어서,
 * 들어오는 RPS가 0이면 비용도 정말 0원이지만, "계산을 못 해서 빠졌다"와 구분되게 표시해야 한다.
 */
describe("summarizeArchitectureCost — 3단계: LAMBDA", () => {
  it("들어오는 RPS가 있으면 요청 요금 + 실행 시간 요금 두 구성요소로 계산되고, 프리티어 반영 문구가 붙는다", () => {
    const summary = summarizeArchitectureCost([node("fn1", "LAMBDA")], PRESETS, new Map([["fn1", 100]]));
    const line = summary.lines[0]!;

    expect(line.unresolvedReason).toBeUndefined();
    expect(line.components).toHaveLength(2);
    expect(line.components!.map((component) => component.label)).toEqual(["요청", "실행 시간(GB-초)"]);
    expect(line.monthlyCostUsd).toBeCloseTo(line.components!.reduce((sum, component) => sum + component.subtotalUsd, 0), 5);
    expect(line.isPartial).toBe(true);
    expect(line.partialNote).toContain("프리티어");
    expect(summary.isLowerBound).toBe(true);
  });

  it("들어오는 RPS가 0이면 비용은 정말 0원이지만 '트래픽 연결 없음' 안내가 붙는다", () => {
    const summary = summarizeArchitectureCost([node("fn1", "LAMBDA")], PRESETS, new Map([["fn1", 0]]));
    const line = summary.lines[0]!;

    expect(line.monthlyCostUsd).toBe(0);
    expect(line.isPartial).toBe(true);
    expect(line.partialNote).toContain("트래픽 연결 없음");
  });

  it("rpsByNodeId 자체가 없어도(전파 정보 없음) 0으로 보고 계산한다(needs-input으로 막지 않음)", () => {
    const summary = summarizeArchitectureCost([node("fn1", "LAMBDA")], PRESETS);
    const line = summary.lines[0]!;

    expect(line.unresolvedReason).toBeUndefined();
    expect(line.monthlyCostUsd).toBe(0);
  });

  it("메모리·실행 시간·아키텍처 중 하나라도 직접 지정하지 않으면 Lambda 기본값 가정을 포함하고, 전부 지정하면 빠진다", () => {
    const withDefaults = summarizeArchitectureCost([node("fn1", "LAMBDA")], PRESETS, new Map([["fn1", 100]]));
    expect(withDefaults.costAssumptions.map((a) => a.label)).toContain("Lambda");

    const withExplicit = summarizeArchitectureCost(
      [node("fn1", "LAMBDA", { label: "Fn", lambdaMemoryMb: 256, lambdaAvgDurationMs: 50, lambdaArchitecture: "arm64" })],
      PRESETS,
      new Map([["fn1", 100]]),
    );
    expect(withExplicit.costAssumptions.map((a) => a.label)).not.toContain("Lambda");
  });

  it("arm64가 x86_64보다 실행 시간 단가가 싸서 같은 입력이면 비용이 더 낮다", () => {
    const x86 = summarizeArchitectureCost(
      [node("fn1", "LAMBDA", { label: "Fn", lambdaArchitecture: "x86_64" })],
      PRESETS,
      new Map([["fn1", 1000]]),
    );
    const arm = summarizeArchitectureCost(
      [node("fn1", "LAMBDA", { label: "Fn", lambdaArchitecture: "arm64" })],
      PRESETS,
      new Map([["fn1", 1000]]),
    );
    expect(arm.totalMonthlyCostUsd).toBeLessThan(x86.totalMonthlyCostUsd);
  });

  it("Provisioned Concurrency를 켜면 구성요소가 추가되고, 프리티어 문구 대신 전용 안내가 붙는다(RPS=0이어도 비용이 0이 아니다)", () => {
    const summary = summarizeArchitectureCost(
      [node("fn1", "LAMBDA", { label: "Fn", lambdaProvisionedConcurrency: 2 })],
      PRESETS,
      new Map([["fn1", 0]]),
    );
    const line = summary.lines[0]!;

    expect(line.components!.map((component) => component.label)).toContain("프로비전된 동시성");
    expect(line.monthlyCostUsd).toBeGreaterThan(0);
    expect(line.isPartial).toBe(true);
    expect(line.partialNote).toContain("Provisioned Concurrency");
    expect(line.partialNote).toContain("프리티어 미적용");
  });

  it("임시 스토리지를 512MB 초과로 설정하면 초과분 요금 구성요소가 추가된다", () => {
    const summary = summarizeArchitectureCost(
      [node("fn1", "LAMBDA", { label: "Fn", lambdaEphemeralStorageMb: 1024 })],
      PRESETS,
      new Map([["fn1", 100]]),
    );
    const line = summary.lines[0]!;
    expect(line.components!.map((component) => component.label)).toContain("임시 스토리지 초과분");
  });

  it("임시 스토리지를 512MB 이하로 설정하면 무료라서 추가 구성요소가 없다", () => {
    const summary = summarizeArchitectureCost(
      [node("fn1", "LAMBDA", { label: "Fn", lambdaEphemeralStorageMb: 512 })],
      PRESETS,
      new Map([["fn1", 100]]),
    );
    const line = summary.lines[0]!;
    expect(line.components).toHaveLength(2);
  });
});

describe("summarizeArchitectureCost — 5단계: API_GATEWAY", () => {
  it("들어오는 RPS가 있으면 요청 요금 하나로 계산되고, 프리티어 미반영 안내가 붙는다", () => {
    const summary = summarizeArchitectureCost([node("gw1", "API_GATEWAY")], PRESETS, new Map([["gw1", 100]]));
    const line = summary.lines[0]!;

    expect(line.unresolvedReason).toBeUndefined();
    expect(line.components).toHaveLength(1);
    expect(line.components![0]!.label).toBe("요청");
    expect(line.monthlyCostUsd).toBeGreaterThan(0);
    expect(line.excludedItemsNote).toContain("무료 제공량");
  });

  it("들어오는 RPS가 0이면 비용은 정말 0원이지만 '트래픽 연결 없음' 안내가 붙는다", () => {
    const summary = summarizeArchitectureCost([node("gw1", "API_GATEWAY")], PRESETS, new Map([["gw1", 0]]));
    const line = summary.lines[0]!;

    expect(line.monthlyCostUsd).toBe(0);
    expect(line.isPartial).toBe(true);
    expect(line.partialNote).toContain("트래픽 연결 없음");
  });

  it("rpsByNodeId 자체가 없어도(전파 정보 없음) 0으로 보고 계산한다(needs-input으로 막지 않음)", () => {
    const summary = summarizeArchitectureCost([node("gw1", "API_GATEWAY")], PRESETS);
    const line = summary.lines[0]!;

    expect(line.unresolvedReason).toBeUndefined();
    expect(line.monthlyCostUsd).toBe(0);
  });

  it("API 종류를 직접 지정하지 않으면 기본값(HTTP) 가정을 포함하고, 지정하면 빠진다", () => {
    const withDefault = summarizeArchitectureCost([node("gw1", "API_GATEWAY")], PRESETS, new Map([["gw1", 100]]));
    expect(withDefault.costAssumptions.map((a) => a.label)).toContain("API Gateway");

    const withExplicit = summarizeArchitectureCost(
      [node("gw1", "API_GATEWAY", { label: "GW", apiGatewayType: "REST" })],
      PRESETS,
      new Map([["gw1", 100]]),
    );
    expect(withExplicit.costAssumptions.map((a) => a.label)).not.toContain("API Gateway");
  });

  it("REST API는 같은 트래픽에서 HTTP API보다 비싸다", () => {
    const http = summarizeArchitectureCost(
      [node("gw1", "API_GATEWAY", { label: "GW", apiGatewayType: "HTTP" })],
      PRESETS,
      new Map([["gw1", 1000]]),
    );
    const rest = summarizeArchitectureCost(
      [node("gw1", "API_GATEWAY", { label: "GW", apiGatewayType: "REST" })],
      PRESETS,
      new Map([["gw1", 1000]]),
    );
    expect(rest.totalMonthlyCostUsd).toBeGreaterThan(http.totalMonthlyCostUsd);
  });
});

describe("summarizeArchitectureCost — 6단계: ECS(EC2 launch type)", () => {
  const ECS_PRESETS: ComponentPresetCatalogItem[] = [
    ...PRESETS,
    {
      code: "ecs-ec2-t3-medium",
      componentType: "ECS",
      displayName: "EC2 t3.medium",
      serviceRateRps: 150,
      monthlyCostUsd: 30,
      sourceNote: "",
    },
  ];

  it("WEB_SERVER와 같은 방식으로 프리셋 단가 × 인스턴스 수를 계산한다", () => {
    const nodes = [node("ecs1", "ECS", { label: "ECS", presetCode: "ecs-ec2-t3-medium", instanceCount: 2 })];
    const summary = summarizeArchitectureCost(nodes, ECS_PRESETS);

    expect(summary.totalMonthlyCostUsd).toBe(60);
    expect(summary.lines[0]!.components).toEqual([{ label: "인스턴스-시간", quantity: 2, unitCostUsd: 30, subtotalUsd: 60 }]);
    expect(summary.lines[0]!.costFree).toBeUndefined();
  });

  it("프리셋을 아직 안 골랐으면 needs-preset으로 표시된다", () => {
    const summary = summarizeArchitectureCost([node("ecs1", "ECS")], ECS_PRESETS);
    expect(summary.lines[0]!.unresolvedReason).toBe("needs-preset");
    expect(summary.lines[0]!.monthlyCostUsd).toBeUndefined();
  });
});

describe("summarizeArchitectureCost — 7단계: APP_RUNNER", () => {
  it("vCPU·메모리를 아직 안 골랐으면 needs-input이다", () => {
    const summary = summarizeArchitectureCost([node("ar1", "APP_RUNNER")], PRESETS);
    expect(summary.lines[0]!.unresolvedReason).toBe("needs-input");
    expect(summary.lines[0]!.monthlyCostUsd).toBeUndefined();
  });

  it("트래픽이 없어도 최소 인스턴스(메모리)만큼은 계속 과금되고 isPartial은 켜지지 않는다", () => {
    const nodes = [node("ar1", "APP_RUNNER", { label: "App Runner", appRunnerVcpu: 1, appRunnerMemoryGb: 2 })];
    const summary = summarizeArchitectureCost(nodes, PRESETS);
    const line = summary.lines[0]!;

    expect(line.monthlyCostUsd).toBeGreaterThan(0);
    expect(line.isPartial).toBeUndefined();
  });

  it("트래픽이 있으면 vCPU 요금이 추가로 붙어 트래픽 없을 때보다 비싸다", () => {
    const nodes = [node("ar1", "APP_RUNNER", { label: "App Runner", appRunnerVcpu: 1, appRunnerMemoryGb: 2 })];
    const withoutTraffic = summarizeArchitectureCost(nodes, PRESETS);
    const withTraffic = summarizeArchitectureCost(nodes, PRESETS, new Map([["ar1", 100]]));

    expect(withTraffic.totalMonthlyCostUsd).toBeGreaterThan(withoutTraffic.totalMonthlyCostUsd);
  });

  it("동시성·최소 인스턴스 수를 직접 안 정하면 costAssumptions에 App Runner 기본값 안내가 들어간다", () => {
    const withDefaults = summarizeArchitectureCost(
      [node("ar1", "APP_RUNNER", { label: "App Runner", appRunnerVcpu: 1, appRunnerMemoryGb: 2 })],
      PRESETS,
    );
    expect(withDefaults.costAssumptions.some((a) => a.label === "App Runner")).toBe(true);

    const withExplicit = summarizeArchitectureCost(
      [
        node("ar1", "APP_RUNNER", {
          label: "App Runner",
          appRunnerVcpu: 1,
          appRunnerMemoryGb: 2,
          appRunnerMaxConcurrency: 50,
          appRunnerMinInstanceCount: 2,
        }),
      ],
      PRESETS,
    );
    expect(withExplicit.costAssumptions.some((a) => a.label === "App Runner")).toBe(false);
  });
});

describe("summarizeArchitectureCost — 8단계: ELASTIC_BEANSTALK(ECS와 같은 이유로 EC2 프리셋 재사용)", () => {
  const EB_PRESETS: ComponentPresetCatalogItem[] = [
    ...PRESETS,
    {
      code: "eb-ec2-t3-medium",
      componentType: "ELASTIC_BEANSTALK",
      displayName: "EC2 t3.medium",
      serviceRateRps: 150,
      monthlyCostUsd: 30,
      sourceNote: "",
    },
  ];

  it("WEB_SERVER와 같은 방식으로 프리셋 단가 × 인스턴스 수를 계산한다", () => {
    const nodes = [node("eb1", "ELASTIC_BEANSTALK", { label: "EB", presetCode: "eb-ec2-t3-medium", instanceCount: 2 })];
    const summary = summarizeArchitectureCost(nodes, EB_PRESETS);

    expect(summary.totalMonthlyCostUsd).toBe(60);
    expect(summary.lines[0]!.components).toEqual([{ label: "인스턴스-시간", quantity: 2, unitCostUsd: 30, subtotalUsd: 60 }]);
    expect(summary.lines[0]!.costFree).toBeUndefined();
  });

  it("프리셋을 아직 안 골랐으면 needs-preset으로 표시된다", () => {
    const summary = summarizeArchitectureCost([node("eb1", "ELASTIC_BEANSTALK")], EB_PRESETS);
    expect(summary.lines[0]!.unresolvedReason).toBe("needs-preset");
    expect(summary.lines[0]!.monthlyCostUsd).toBeUndefined();
  });
});

describe("summarizeArchitectureCost — 9단계: DYNAMODB(On-Demand)", () => {
  it("트래픽이 없고 스토리지도 안 정했으면 월 비용 $0이고 트래픽 없음으로 isPartial이 켜진다", () => {
    const summary = summarizeArchitectureCost([node("ddb1", "DYNAMODB")], PRESETS);
    const line = summary.lines[0]!;
    expect(line.monthlyCostUsd).toBe(0);
    expect(line.isPartial).toBe(true);
  });

  it("트래픽이 있으면 쓰기/읽기 요청 단위(WRU/RRU) 구성요소가 생기고 비용이 0보다 크다", () => {
    const nodes = [node("ddb1", "DYNAMODB", { label: "DynamoDB" })];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["ddb1", 100]]));
    const line = summary.lines[0]!;

    expect(line.monthlyCostUsd).toBeGreaterThan(0);
    expect(line.components?.some((c) => c.label === "쓰기 요청 단위(WRU)")).toBe(true);
    expect(line.components?.some((c) => c.label === "읽기 요청 단위(RRU)")).toBe(true);
  });

  it("트래픽이 없어도 스토리지를 정했으면(25GB 초과분) 그만큼 과금되고 isPartial은 켜지지 않는다", () => {
    const nodes = [node("ddb1", "DYNAMODB", { label: "DynamoDB", dynamoDbStorageGb: 125 })];
    const summary = summarizeArchitectureCost(nodes, PRESETS);
    const line = summary.lines[0]!;

    expect(line.monthlyCostUsd).toBeCloseTo(25, 5);
    expect(line.isPartial).toBeUndefined();
  });

  it("아이템 크기·쓰기 비율·일관성을 직접 안 정하면 costAssumptions에 DynamoDB 기본값 안내가 들어간다", () => {
    const withDefaults = summarizeArchitectureCost([node("ddb1", "DYNAMODB", { label: "DynamoDB" })], PRESETS, new Map([["ddb1", 100]]));
    expect(withDefaults.costAssumptions.some((a) => a.label === "DynamoDB")).toBe(true);

    const withExplicit = summarizeArchitectureCost(
      [
        node("ddb1", "DYNAMODB", {
          label: "DynamoDB",
          dynamoDbItemSizeKb: 2,
          dynamoDbWriteRatioPercent: 30,
          dynamoDbConsistency: "STRONG",
        }),
      ],
      PRESETS,
      new Map([["ddb1", 100]]),
    );
    expect(withExplicit.costAssumptions.some((a) => a.label === "DynamoDB")).toBe(false);
  });
});

describe("summarizeArchitectureCost — 10단계: S3", () => {
  it("트래픽이 없고 스토리지도 안 정했으면 월 비용 $0이고 트래픽 없음으로 isPartial이 켜진다", () => {
    const summary = summarizeArchitectureCost([node("s3-1", "S3")], PRESETS);
    const line = summary.lines[0]!;
    expect(line.monthlyCostUsd).toBe(0);
    expect(line.isPartial).toBe(true);
  });

  it("트래픽이 있으면 요청(PUT/GET) 구성요소가 생기고 비용이 0보다 크다", () => {
    const nodes = [node("s3-1", "S3", { label: "Bucket" })];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["s3-1", 100]]));
    const line = summary.lines[0]!;

    expect(line.monthlyCostUsd).toBeGreaterThan(0);
    expect(line.components?.some((c) => c.label === "요청(PUT/GET)")).toBe(true);
  });

  it("트래픽이 없어도 스토리지를 정했으면 그만큼 과금되고 isPartial은 켜지지 않는다", () => {
    const nodes = [node("s3-1", "S3", { label: "Bucket", s3StorageGb: 100 })];
    const summary = summarizeArchitectureCost(nodes, PRESETS);
    const line = summary.lines[0]!;

    // 100GB × $0.023/GB(Standard 첫 구간) = $2.30
    expect(line.monthlyCostUsd).toBeCloseTo(2.3, 1);
    expect(line.isPartial).toBeUndefined();
  });

  it("스토리지 클래스를 안 정하면 costAssumptions에 S3 기본값 안내가 들어간다", () => {
    const withDefaults = summarizeArchitectureCost([node("s3-1", "S3", { label: "Bucket" })], PRESETS, new Map([["s3-1", 100]]));
    expect(withDefaults.costAssumptions.some((a) => a.label === "S3")).toBe(true);

    const withExplicit = summarizeArchitectureCost(
      [node("s3-1", "S3", { label: "Bucket", s3StorageClass: "GLACIER", s3PutRatioPercent: 50 })],
      PRESETS,
      new Map([["s3-1", 100]]),
    );
    expect(withExplicit.costAssumptions.some((a) => a.label === "S3")).toBe(false);
  });
});

describe("summarizeArchitectureCost — 10단계: SQS", () => {
  it("메시지 트래픽이 없으면 월 비용 $0이고 트래픽 없음으로 isPartial이 켜진다", () => {
    const summary = summarizeArchitectureCost([node("sqs-1", "SQS")], PRESETS);
    const line = summary.lines[0]!;
    expect(line.monthlyCostUsd).toBe(0);
    expect(line.isPartial).toBe(true);
  });

  it("무료 제공량(월 100만 건)을 넘는 트래픽은 과금된다", () => {
    const nodes = [node("sqs-1", "SQS", { label: "Queue" })];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["sqs-1", 100]]));
    expect(summary.lines[0]!.monthlyCostUsd).toBeGreaterThan(0);
  });

  it("FIFO 큐는 같은 트래픽에서 표준 큐보다 더 비싸다", () => {
    const summaryStandard = summarizeArchitectureCost(
      [node("sqs-1", "SQS", { label: "Queue", sqsQueueType: "STANDARD" })],
      PRESETS,
      new Map([["sqs-1", 1000]]),
    );
    const summaryFifo = summarizeArchitectureCost(
      [node("sqs-1", "SQS", { label: "Queue", sqsQueueType: "FIFO" })],
      PRESETS,
      new Map([["sqs-1", 1000]]),
    );
    expect(summaryFifo.lines[0]!.monthlyCostUsd!).toBeGreaterThan(summaryStandard.lines[0]!.monthlyCostUsd!);
  });
});

describe("summarizeArchitectureCost — 10단계: SNS", () => {
  it("발행 트래픽이 없으면 월 비용 $0이고 트래픽 없음으로 isPartial이 켜진다", () => {
    const summary = summarizeArchitectureCost([node("sns-1", "SNS")], PRESETS);
    const line = summary.lines[0]!;
    expect(line.monthlyCostUsd).toBe(0);
    expect(line.isPartial).toBe(true);
  });

  it("SQS로만 나가는 선은 전달 요금 구성요소가 안 생긴다(발행 요금만)", () => {
    const nodes = [node("sns-1", "SNS", { label: "Topic" }), node("sqs-1", "SQS", { label: "Queue" })];
    const edges = [{ id: "e1", source: "sns-1", target: "sqs-1" }];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["sns-1", 10]]), edges);
    const line = summary.lines.find((l) => l.nodeId === "sns-1")!;
    expect(line.components?.some((c) => c.label === "HTTP/HTTPS 전달")).toBe(false);
  });

  it("HTTP/HTTPS로 나가는 선(SQS/Lambda 아님)이 있으면 전달 요금 구성요소가 추가된다", () => {
    const nodes = [node("sns-1", "SNS", { label: "Topic" }), node("api-1", "API_GATEWAY", { label: "API" })];
    const edges = [{ id: "e1", source: "sns-1", target: "api-1" }];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["sns-1", 10]]), edges);
    const line = summary.lines.find((l) => l.nodeId === "sns-1")!;
    expect(line.components?.some((c) => c.label === "HTTP/HTTPS 전달")).toBe(true);
  });
});

describe("summarizeArchitectureCost — 11단계: Route 53", () => {
  it("쿼리 트래픽이 없어도 호스팅 영역 고정 요금($0.50)은 반영되고 isPartial이 켜진다", () => {
    const summary = summarizeArchitectureCost([node("r53-1", "ROUTE53")], PRESETS);
    const line = summary.lines[0]!;
    expect(line.monthlyCostUsd).toBeCloseTo(0.5, 2);
    expect(line.isPartial).toBe(true);
  });

  it("쿼리 트래픽이 있으면 쿼리 요금이 고정 요금 위에 추가된다", () => {
    const summary = summarizeArchitectureCost([node("r53-1", "ROUTE53")], PRESETS, new Map([["r53-1", 1000]]));
    const line = summary.lines[0]!;
    expect(line.monthlyCostUsd!).toBeGreaterThan(0.5);
    expect(line.isPartial).toBeFalsy();
  });
});

describe("summarizeArchitectureCost — 11단계: WAF", () => {
  it("요청 트래픽이 없어도 Web ACL + 규칙(기본값 1개) 고정 요금($6)은 반영되고 isPartial이 켜진다", () => {
    const summary = summarizeArchitectureCost([node("waf-1", "WAF")], PRESETS);
    const line = summary.lines[0]!;
    expect(line.monthlyCostUsd).toBeCloseTo(6, 2);
    expect(line.isPartial).toBe(true);
  });

  it("규칙 수를 직접 입력하면 규칙 요금이 그만큼 늘어난다", () => {
    const summary = summarizeArchitectureCost([node("waf-1", "WAF", { label: "ACL", wafRuleCount: 5 })], PRESETS);
    const line = summary.lines[0]!;
    expect(line.monthlyCostUsd).toBeCloseTo(10, 2);
  });

  it("요청 트래픽이 있으면 요청 처리 요금이 고정 요금 위에 추가된다", () => {
    const summary = summarizeArchitectureCost([node("waf-1", "WAF")], PRESETS, new Map([["waf-1", 1000]]));
    const line = summary.lines[0]!;
    expect(line.monthlyCostUsd!).toBeGreaterThan(6);
  });
});

describe("summarizeArchitectureCost — 11단계: Global Accelerator", () => {
  it("트래픽과 무관하게 항상 같은 시간당 고정 요금($18.25)만 반영되고 isPartial이 꺼져 있다", () => {
    const summary = summarizeArchitectureCost([node("ga-1", "GLOBAL_ACCELERATOR")], PRESETS);
    const line = summary.lines[0]!;
    expect(line.monthlyCostUsd).toBeCloseTo(18.25, 2);
    expect(line.isPartial).toBeFalsy();
  });
});

describe("summarizeArchitectureCost — 12단계: Kinesis Data Streams(On-Demand)", () => {
  it("레코드 트래픽이 없어도 스트림-시간 고정 요금($29.2)은 반영되고 isPartial이 켜진다", () => {
    const summary = summarizeArchitectureCost([node("kds-1", "KINESIS_DATA_STREAMS")], PRESETS);
    const line = summary.lines[0]!;
    expect(line.monthlyCostUsd).toBeCloseTo(29.2, 2);
    expect(line.isPartial).toBe(true);
  });

  it("레코드 트래픽이 있으면 수신(Incoming) 요금이 고정 요금 위에 추가된다", () => {
    const summary = summarizeArchitectureCost([node("kds-1", "KINESIS_DATA_STREAMS")], PRESETS, new Map([["kds-1", 100]]));
    const line = summary.lines[0]!;
    expect(line.monthlyCostUsd!).toBeGreaterThan(29.2);
    expect(line.isPartial).toBeFalsy();
  });

  it("나가는 선(컨슈머)이 있으면 조회(Outgoing) 요금 구성요소가 추가된다", () => {
    const nodes = [node("kds-1", "KINESIS_DATA_STREAMS", { label: "Stream" }), node("lambda-1", "LAMBDA", { label: "Consumer" })];
    const edges = [{ id: "e1", source: "kds-1", target: "lambda-1" }];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["kds-1", 100]]), edges);
    const line = summary.lines.find((l) => l.nodeId === "kds-1")!;
    expect(line.components?.some((c) => c.label === "조회(Outgoing)")).toBe(true);
  });

  it("컨슈머가 없으면 조회(Outgoing) 요금 구성요소가 안 생긴다", () => {
    const summary = summarizeArchitectureCost([node("kds-1", "KINESIS_DATA_STREAMS")], PRESETS, new Map([["kds-1", 100]]));
    const line = summary.lines[0]!;
    expect(line.components?.some((c) => c.label === "조회(Outgoing)")).toBe(false);
  });
});

describe("summarizeArchitectureCost — 13단계: Kinesis Data Firehose", () => {
  it("수집 트래픽이 없으면 요금이 0원이고 isPartial이 켜진다", () => {
    const summary = summarizeArchitectureCost([node("fh-1", "KINESIS_DATA_FIREHOSE")], PRESETS);
    const line = summary.lines[0]!;
    expect(line.monthlyCostUsd).toBe(0);
    expect(line.isPartial).toBe(true);
  });

  it("레코드 트래픽이 있으면 5KB 티어 요금(1단, $0.029/GB)으로 수집 요금이 계산된다", () => {
    const summary = summarizeArchitectureCost([node("fh-1", "KINESIS_DATA_FIREHOSE")], PRESETS, new Map([["fh-1", 100]]));
    const line = summary.lines[0]!;
    // 100rps * 5KB * 730시간 / 1,000,000 = 1314GB → 1314 * 0.029 = $38.106
    expect(line.monthlyCostUsd).toBeCloseTo(38.11, 1);
    expect(line.isPartial).toBeFalsy();
  });

  it("포맷 변환을 켜면 포맷 변환 요금 구성요소가 추가된다", () => {
    const summary = summarizeArchitectureCost(
      [node("fh-1", "KINESIS_DATA_FIREHOSE", { label: "Firehose", firehoseFormatConversionEnabled: true })],
      PRESETS,
      new Map([["fh-1", 100]]),
    );
    const line = summary.lines[0]!;
    expect(line.components?.some((c) => c.label === "포맷 변환")).toBe(true);
  });

  it("동적 파티셔닝을 켜면 처리/S3 객체 요금 구성요소가 추가되고, 꺼져 있으면 JQ 파서 요금은 없다", () => {
    const summary = summarizeArchitectureCost(
      [node("fh-1", "KINESIS_DATA_FIREHOSE", { label: "Firehose", firehoseDynamicPartitioningEnabled: true })],
      PRESETS,
      new Map([["fh-1", 100]]),
    );
    const line = summary.lines[0]!;
    expect(line.components?.some((c) => c.label === "동적 파티셔닝(처리)")).toBe(true);
    expect(line.components?.some((c) => c.label.startsWith("동적 파티셔닝(S3 객체"))).toBe(true);
    expect(line.components?.some((c) => c.label === "JQ 파서")).toBe(false);
  });

  it("동적 파티셔닝 + JQ 파서를 모두 켜면 JQ 파서 요금 구성요소도 추가된다", () => {
    const summary = summarizeArchitectureCost(
      [
        node("fh-1", "KINESIS_DATA_FIREHOSE", {
          label: "Firehose",
          firehoseDynamicPartitioningEnabled: true,
          firehoseJqParserEnabled: true,
        }),
      ],
      PRESETS,
      new Map([["fh-1", 100]]),
    );
    const line = summary.lines[0]!;
    expect(line.components?.some((c) => c.label === "JQ 파서")).toBe(true);
  });
});

describe("summarizeArchitectureCost — 0단계: 미지원 타입", () => {
  it("COST_RELEVANT_TYPES에 없는 타입(EVENTBRIDGE)은 조용히 빠지지 않고 not-supported로 표시되며 하한값이 켜진다", () => {
    const summary = summarizeArchitectureCost([node("fn1", "EVENTBRIDGE")], PRESETS);

    expect(summary.lines).toHaveLength(1);
    expect(summary.eligibleCount).toBe(1);
    expect(summary.resolvedCount).toBe(0);
    expect(summary.lines[0]!.unresolvedReason).toBe("not-supported");
    expect(summary.isLowerBound).toBe(true);
    expect(summary.totalMonthlyCostUsd).toBe(0);
  });
});

/** 4단계: CDN 없이 사용자에게 직접 응답하는 경로의 인터넷 아웃바운드 전송 요금. */
describe("summarizeArchitectureCost — 4단계: 인터넷 데이터 전송(아웃바운드)", () => {
  function edge(id: string, source: string, target: string) {
    return { id, source, target };
  }

  it("USER와 바로 연결된 ALB(CDN 없음)는 인터넷 아웃바운드 전송 요금이 추가 구성요소로 붙는다", () => {
    const nodes = [node("user1", "USER", { label: "User", entryAvgRps: 100 }), node("alb1", "LOAD_BALANCER")];
    const edges = [edge("e1", "user1", "alb1")];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["alb1", 100]]), edges);
    const line = summary.lines.find((l) => l.nodeId === "alb1")!;

    expect(line.components?.some((c) => c.label === "인터넷 데이터 전송(아웃바운드)")).toBe(true);
    expect(line.isPartial).toBe(true);
    expect(line.partialNote).toContain("프리티어");
  });

  it("CDN 뒤(2홉 이상)의 ALB는 인터넷 아웃바운드 전송 요금이 붙지 않는다 — CloudFront 자체 요금에 이미 포함되기 때문", () => {
    const nodes = [node("user1", "USER"), node("cdn1", "CDN"), node("alb1", "LOAD_BALANCER")];
    const edges = [edge("e1", "user1", "cdn1"), edge("e2", "cdn1", "alb1")];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["cdn1", 100], ["alb1", 80]]), edges);
    const albLine = summary.lines.find((l) => l.nodeId === "alb1")!;

    expect(albLine.components?.some((c) => c.label === "인터넷 데이터 전송(아웃바운드)")).toBeFalsy();
  });

  it("edges를 안 넘기면(기존 호출부와의 호환) 인터넷 아웃바운드 전송 요금이 붙지 않는다", () => {
    const summary = summarizeArchitectureCost([node("alb1", "LOAD_BALANCER")], PRESETS, new Map([["alb1", 100]]));
    const line = summary.lines[0]!;

    expect(line.components?.some((c) => c.label === "인터넷 데이터 전송(아웃바운드)")).toBeFalsy();
  });

  it("5단계: USER와 바로 연결된 API Gateway도 인터넷 아웃바운드 전송 요금이 추가 구성요소로 붙는다", () => {
    const nodes = [node("user1", "USER", { label: "User", entryAvgRps: 100 }), node("gw1", "API_GATEWAY")];
    const edges = [edge("e1", "user1", "gw1")];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["gw1", 100]]), edges);
    const line = summary.lines.find((l) => l.nodeId === "gw1")!;

    expect(line.components?.some((c) => c.label === "인터넷 데이터 전송(아웃바운드)")).toBe(true);
  });

  it("6단계: USER와 바로 연결된 ECS도 인터넷 아웃바운드 전송 요금이 추가 구성요소로 붙는다", () => {
    const ecsPresets: ComponentPresetCatalogItem[] = [
      ...PRESETS,
      { code: "ecs-ec2-t3-medium", componentType: "ECS", displayName: "EC2 t3.medium", monthlyCostUsd: 30, sourceNote: "" },
    ];
    const nodes = [
      node("user1", "USER", { label: "User", entryAvgRps: 100 }),
      node("ecs1", "ECS", { label: "ECS", presetCode: "ecs-ec2-t3-medium" }),
    ];
    const edges = [edge("e1", "user1", "ecs1")];
    const summary = summarizeArchitectureCost(nodes, ecsPresets, new Map([["ecs1", 100]]), edges);
    const line = summary.lines.find((l) => l.nodeId === "ecs1")!;

    expect(line.components?.some((c) => c.label === "인터넷 데이터 전송(아웃바운드)")).toBe(true);
  });

  it("7단계: USER와 바로 연결된 App Runner도 인터넷 아웃바운드 전송 요금이 추가 구성요소로 붙는다", () => {
    const nodes = [
      node("user1", "USER", { label: "User", entryAvgRps: 100 }),
      node("ar1", "APP_RUNNER", { label: "App Runner", appRunnerVcpu: 1, appRunnerMemoryGb: 2 }),
    ];
    const edges = [edge("e1", "user1", "ar1")];
    const summary = summarizeArchitectureCost(nodes, PRESETS, new Map([["ar1", 100]]), edges);
    const line = summary.lines.find((l) => l.nodeId === "ar1")!;

    expect(line.components?.some((c) => c.label === "인터넷 데이터 전송(아웃바운드)")).toBe(true);
  });

  it("8단계: USER와 바로 연결된 Elastic Beanstalk도 인터넷 아웃바운드 전송 요금이 추가 구성요소로 붙는다", () => {
    const ebPresets: ComponentPresetCatalogItem[] = [
      ...PRESETS,
      { code: "eb-ec2-t3-medium", componentType: "ELASTIC_BEANSTALK", displayName: "EC2 t3.medium", monthlyCostUsd: 30, sourceNote: "" },
    ];
    const nodes = [
      node("user1", "USER", { label: "User", entryAvgRps: 100 }),
      node("eb1", "ELASTIC_BEANSTALK", { label: "EB", presetCode: "eb-ec2-t3-medium" }),
    ];
    const edges = [edge("e1", "user1", "eb1")];
    const summary = summarizeArchitectureCost(nodes, ebPresets, new Map([["eb1", 100]]), edges);
    const line = summary.lines.find((l) => l.nodeId === "eb1")!;

    expect(line.components?.some((c) => c.label === "인터넷 데이터 전송(아웃바운드)")).toBe(true);
  });
});
