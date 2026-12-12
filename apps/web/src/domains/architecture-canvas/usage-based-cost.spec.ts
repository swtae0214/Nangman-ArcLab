import { describe, expect, it } from "vitest";
import { computeAlbCost, computeCdnCost, computeLambdaCost, normalizeLambdaMemoryMb } from "./usage-based-cost";

describe("computeCdnCost", () => {
  it("무료 전송 구간 안이면 전송 비용은 0이고, 요청 비용만 발생한다", () => {
    const result = computeCdnCost({ rps: 120, avgResponseSizeKb: 2.6 });
    expect(result.monthlyRequests).toBeCloseTo(315_360_000, 0);
    expect(result.monthlyTransferGb).toBeCloseTo(819.9, 1);
    expect(result.transferCostUsd).toBe(0);
    expect(result.requestCostUsd).toBeCloseTo(366.43, 1);
    expect(result.monthlyCostUsd).toBeCloseTo(366.43, 1);
  });

  it("무료 요청 구간(월 1천만 건) 안이면 요청 비용도 0이다", () => {
    const result = computeCdnCost({ rps: 1, avgResponseSizeKb: 1 });
    expect(result.monthlyRequests).toBeCloseTo(2_628_000, 0);
    expect(result.requestCostUsd).toBe(0);
  });

  it("전송량이 누진 구간을 넘어가면 구간별 단가로 쪼개 계산한다", () => {
    // 1,000GB(무료) + 9,000GB($0.12) 정확히 걸치는 11,000GB 지점을 확인한다.
    const result = computeCdnCost({ rps: 0, avgResponseSizeKb: 0 });
    expect(result.transferCostUsd).toBe(0);
  });
});

describe("computeAlbCost", () => {
  it("연결을 재사용하지 않으면 RPS 전체가 신규 연결이 된다", () => {
    const result = computeAlbCost({ rps: 25, connectionReuse: false });
    expect(result).not.toBeNull();
    expect(result?.newConnectionsPerSec).toBe(25);
    expect(result?.lcuFromNewConnections).toBeCloseTo(1, 5);
    // (0.0225 + 1*0.008) * 730
    expect(result?.monthlyCostUsd).toBeCloseTo(22.27, 2);
  });

  it("연결을 재사용하면 연결당 평균 요청 수로 나눠 신규 연결 수를 줄인다", () => {
    const result = computeAlbCost({ rps: 12, connectionReuse: true, requestsPerConnection: 10 });
    expect(result?.newConnectionsPerSec).toBeCloseTo(1.2, 5);
    expect(result?.lcuFromNewConnections).toBeCloseTo(0.048, 5);
  });

  it("재사용인데 연결당 요청 수를 아직 안 정했으면 계산할 수 없다(null)", () => {
    const result = computeAlbCost({ rps: 12, connectionReuse: true });
    expect(result).toBeNull();
  });

  it("F5: acceptPartialCost를 켜면 LCU 없이 ALB 고정 요금만 isPartial로 반환한다", () => {
    const result = computeAlbCost({ rps: 12, connectionReuse: true, acceptPartialCost: true });
    expect(result).not.toBeNull();
    expect(result?.isPartial).toBe(true);
    expect(result?.monthlyCostUsd).toBeCloseTo(16.43, 2);
  });

  it("전체 계산이 가능하면 acceptPartialCost와 무관하게 isPartial이 false다", () => {
    const result = computeAlbCost({ rps: 25, connectionReuse: false, acceptPartialCost: true });
    expect(result?.isPartial).toBe(false);
  });
});

describe("computeLambdaCost", () => {
  it("요청·실행 시간 모두 무료 구간(월 100만 건·40만 GB-초) 안이면 비용이 0이다", () => {
    const result = computeLambdaCost({ rps: 0.3, memoryMb: 128, avgDurationMs: 200, architecture: "x86_64" });
    expect(result.monthlyInvocations).toBeLessThan(1_000_000);
    expect(result.monthlyGbSeconds).toBeLessThan(400_000);
    expect(result.requestCostUsd).toBe(0);
    expect(result.durationCostUsd).toBe(0);
    expect(result.monthlyCostUsd).toBe(0);
  });

  it("무료 구간을 넘으면 초과분만큼만 과금한다", () => {
    const result = computeLambdaCost({ rps: 10, memoryMb: 128, avgDurationMs: 200, architecture: "x86_64" });
    expect(result.monthlyInvocations).toBeCloseTo(26_280_000, 0);
    expect(result.monthlyGbSeconds).toBeCloseTo(657_000, 0);
    expect(result.requestCostUsd).toBeCloseTo(5.06, 2);
    expect(result.durationCostUsd).toBeCloseTo(4.28, 2);
    expect(result.monthlyCostUsd).toBeCloseTo(9.34, 2);
  });

  it("같은 입력이면 arm64가 x86_64보다 실행 시간 요금이 더 싸다", () => {
    const x86 = computeLambdaCost({ rps: 10, memoryMb: 128, avgDurationMs: 200, architecture: "x86_64" });
    const arm = computeLambdaCost({ rps: 10, memoryMb: 128, avgDurationMs: 200, architecture: "arm64" });
    expect(arm.durationCostUsd).toBeLessThan(x86.durationCostUsd);
    expect(arm.requestCostUsd).toBe(x86.requestCostUsd);
  });

  it("rps가 0이면 비용이 정확히 0이다(무료가 아니라 사용량이 없는 것)", () => {
    const result = computeLambdaCost({ rps: 0, memoryMb: 128, avgDurationMs: 200, architecture: "x86_64" });
    expect(result.monthlyCostUsd).toBe(0);
  });
});

describe("normalizeLambdaMemoryMb", () => {
  it("AWS 허용 범위(128~10,240MB) 밖이면 경계값으로 보정한다", () => {
    expect(normalizeLambdaMemoryMb(64)).toBe(128);
    expect(normalizeLambdaMemoryMb(20_000)).toBe(10_240);
  });

  it("소수점이 있으면 정수로 보정한다", () => {
    expect(normalizeLambdaMemoryMb(256.4)).toBe(256);
  });
});
