"use client";

import { formatMonthlyCostUsd } from "../node-cost";
import type { SelectedElementInfo } from "../types";
import {
  computeLambdaCost,
  DEFAULT_LAMBDA_ARCHITECTURE,
  DEFAULT_LAMBDA_AVG_DURATION_MS,
  DEFAULT_LAMBDA_MEMORY_MB,
  LAMBDA_FREE_EPHEMERAL_STORAGE_MB,
  LAMBDA_MAX_EPHEMERAL_STORAGE_MB,
  LAMBDA_MAX_MEMORY_MB,
  LAMBDA_MIN_EPHEMERAL_STORAGE_MB,
  LAMBDA_MIN_MEMORY_MB,
  type LambdaArchitecture,
} from "../usage-based-cost";

/**
 * 3단계: Lambda 전용 인스펙터 — 메모리/평균 실행 시간/아키텍처 3개를 입력받고, 나머지(월 호출 수·
 * 요금)는 이 노드로 들어오는 RPS(node.in, 트래픽 전파 엔진 계산값)로 자동 계산한다. 메모리 기본값
 * 128MB는 AWS 콘솔 기본값(출처 있음)이라 "AWS 기본값" 배지를, 평균 실행 시간·아키텍처 기본값은
 * 출처 없는 판단값이라 "가정" 배지를 쓴다.
 */
export function LambdaInspectorSection({
  elementInfo,
  onUpdateUsageBasedCostSettings,
}: {
  elementInfo: SelectedElementInfo;
  onUpdateUsageBasedCostSettings: (
    nodeId: string,
    patch: {
      lambdaMemoryMb?: number;
      lambdaAvgDurationMs?: number;
      lambdaArchitecture?: LambdaArchitecture;
      lambdaProvisionedConcurrency?: number;
      lambdaEphemeralStorageMb?: number;
    },
  ) => void;
}) {
  const rps = elementInfo.computedRps ?? 0;
  const isNoTraffic = rps === 0;
  const memoryMb = elementInfo.lambdaMemoryMb ?? DEFAULT_LAMBDA_MEMORY_MB;
  const isDefaultMemory = elementInfo.lambdaMemoryMb === undefined;
  const avgDurationMs = elementInfo.lambdaAvgDurationMs ?? DEFAULT_LAMBDA_AVG_DURATION_MS;
  const isDefaultDuration = elementInfo.lambdaAvgDurationMs === undefined;
  const architecture = elementInfo.lambdaArchitecture ?? DEFAULT_LAMBDA_ARCHITECTURE;
  const isDefaultArchitecture = elementInfo.lambdaArchitecture === undefined;
  const provisionedConcurrency = elementInfo.lambdaProvisionedConcurrency ?? 0;
  const ephemeralStorageMb = elementInfo.lambdaEphemeralStorageMb ?? LAMBDA_FREE_EPHEMERAL_STORAGE_MB;
  const cost = computeLambdaCost({
    rps,
    memoryMb,
    avgDurationMs,
    architecture,
    provisionedConcurrency,
    ephemeralStorageMb,
  });

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">Lambda 비용</p>
      <div className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            메모리
            {isDefaultMemory && (
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">
                AWS 기본값
              </span>
            )}
          </span>
          <span className="flex items-center gap-1">
            <input
              type="number"
              min={LAMBDA_MIN_MEMORY_MB}
              max={LAMBDA_MAX_MEMORY_MB}
              step={1}
              value={memoryMb}
              onChange={(event) =>
                onUpdateUsageBasedCostSettings(elementInfo.id, {
                  lambdaMemoryMb: event.target.value === "" ? undefined : Number(event.target.value),
                })
              }
              className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
            MB
          </span>
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            평균 실행 시간
            {isDefaultDuration && (
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">
                가정
              </span>
            )}
          </span>
          <span className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              step="any"
              value={avgDurationMs}
              onChange={(event) =>
                onUpdateUsageBasedCostSettings(elementInfo.id, {
                  lambdaAvgDurationMs: event.target.value === "" ? undefined : Number(event.target.value),
                })
              }
              className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
            ms
          </span>
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            아키텍처
            {isDefaultArchitecture && (
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">
                가정
              </span>
            )}
          </span>
          <select
            value={architecture}
            onChange={(event) => onUpdateUsageBasedCostSettings(elementInfo.id, { lambdaArchitecture: event.target.value as LambdaArchitecture })}
            className="rounded border border-gray-300 px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          >
            <option value="x86_64">x86_64</option>
            <option value="arm64">arm64</option>
          </select>
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          프로비전된 동시성
          <span className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              step={1}
              value={provisionedConcurrency}
              onChange={(event) =>
                onUpdateUsageBasedCostSettings(elementInfo.id, {
                  lambdaProvisionedConcurrency: event.target.value === "" ? undefined : Number(event.target.value),
                })
              }
              className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
            개
          </span>
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          임시 스토리지
          <span className="flex items-center gap-1">
            <input
              type="number"
              min={LAMBDA_MIN_EPHEMERAL_STORAGE_MB}
              max={LAMBDA_MAX_EPHEMERAL_STORAGE_MB}
              step={1}
              value={ephemeralStorageMb}
              onChange={(event) =>
                onUpdateUsageBasedCostSettings(elementInfo.id, {
                  lambdaEphemeralStorageMb: event.target.value === "" ? undefined : Number(event.target.value),
                })
              }
              className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
            MB
          </span>
        </label>
        <p className="text-[11px] text-gray-400 dark:text-gray-500">
          기본 {LAMBDA_FREE_EPHEMERAL_STORAGE_MB}MB까지 무료, 최대 {LAMBDA_MAX_EPHEMERAL_STORAGE_MB}MB까지 설정할 수 있어요.
        </p>

        <div className="flex flex-col gap-1 border-t border-gray-100 pt-2 text-xs dark:border-gray-800">
          {isNoTraffic && (
            <p className="rounded bg-amber-50 px-1.5 py-1 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              트래픽 연결 없음: 처리량 0
            </p>
          )}
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>월 호출 수(가정)</span>
            <span>{Math.round(cost.monthlyInvocations).toLocaleString()}건</span>
          </div>
          <div className="flex items-center justify-between font-medium text-gray-700 dark:text-gray-200">
            <span>요청 요금</span>
            <span>${cost.requestCostUsd.toFixed(2)}</span>
          </div>
          <div className="flex items-center justify-between font-medium text-gray-700 dark:text-gray-200">
            <span>실행 시간 요금</span>
            <span>${cost.durationCostUsd.toFixed(2)}</span>
          </div>
          {cost.provisionedConcurrencyCostUsd > 0 && (
            <div className="flex items-center justify-between font-medium text-gray-700 dark:text-gray-200">
              <span>프로비전된 동시성 요금</span>
              <span>${cost.provisionedConcurrencyCostUsd.toFixed(2)}</span>
            </div>
          )}
          {cost.ephemeralStorageCostUsd > 0 && (
            <div className="flex items-center justify-between font-medium text-gray-700 dark:text-gray-200">
              <span>임시 스토리지 초과분</span>
              <span>${cost.ephemeralStorageCostUsd.toFixed(2)}</span>
            </div>
          )}
          <div className="mt-1 flex items-center justify-between border-t border-gray-100 pt-1 font-semibold text-gray-800 dark:border-gray-800 dark:text-gray-100">
            <span>월 예상 비용</span>
            <span>${formatMonthlyCostUsd(cost.monthlyCostUsd)}</span>
          </div>
          {cost.freeTierSkippedForProvisionedConcurrency ? (
            <p className="mt-1 text-[11px] text-gray-400 dark:text-gray-500">
              Provisioned Concurrency 사용 중 — AWS 정책상 프리티어 미적용. 프로비전 구간 전용 할인 단가는 반영 안 하고 평소 단가로
              보수적으로 계산했어요.
            </p>
          ) : (
            !isNoTraffic && (
              <p className="mt-1 text-[11px] text-gray-400 dark:text-gray-500">
                프리티어(월 100만 요청 + 40만 GB-초) 반영됨 — 계정별로 이미 다른 용도로 쓴 프리티어가 있으면 실제 청구액은 더 클 수 있어요.
              </p>
            )
          )}
          <p className="text-[11px] text-gray-400 dark:text-gray-500">SnapStart·Lambda@Edge·API Gateway 등 앞단 서비스 요금은 미반영이에요.</p>
        </div>
      </div>
    </div>
  );
}
