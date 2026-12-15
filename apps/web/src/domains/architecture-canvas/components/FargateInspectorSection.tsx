"use client";

import { formatMonthlyCostUsd, normalizeInstanceCount } from "../node-cost";
import type { SelectedElementInfo } from "../types";
import {
  computeFargateCost,
  FARGATE_EPHEMERAL_STORAGE_FREE_GB,
  FARGATE_EPHEMERAL_STORAGE_MAX_GB,
  FARGATE_VALID_VCPU_OPTIONS,
  getFargateMemoryOptionsGb,
} from "../usage-based-cost";

/**
 * 2단계: FARGATE 전용 인스펙터 — 프리셋 카탈로그가 아니라 AWS가 허용하는 vCPU/메모리 고정 조합
 * 중에서 직접 고르는 방식이다(usage-based-cost.ts의 FARGATE_VALID_COMBOS). vCPU를 바꾸면 그
 * vCPU에서 고를 수 있는 메모리 목록도 같이 바뀌므로, 기존 메모리 값이 새 목록에 없으면 가장 작은
 * 값으로 맞춘다(AWS 콘솔의 드롭다운 동작과 같다).
 */
export function FargateInspectorSection({
  elementInfo,
  onUpdateUsageBasedCostSettings,
  onUpdateCapacitySettings,
}: {
  elementInfo: SelectedElementInfo;
  onUpdateUsageBasedCostSettings: (
    nodeId: string,
    patch: { fargateVcpu?: number; fargateMemoryGb?: number; fargatePublicIp?: boolean; fargateEphemeralStorageGb?: number },
  ) => void;
  onUpdateCapacitySettings: (nodeId: string, patch: { instanceCount?: number }) => void;
}) {
  const vcpu = elementInfo.fargateVcpu;
  const memoryOptions = vcpu !== undefined ? getFargateMemoryOptionsGb(vcpu) : [];
  const memoryGb = elementInfo.fargateMemoryGb;
  const taskCount = normalizeInstanceCount(elementInfo.instanceCount);
  const hasPublicIp = elementInfo.fargatePublicIp ?? false;
  const ephemeralStorageGb = elementInfo.fargateEphemeralStorageGb ?? FARGATE_EPHEMERAL_STORAGE_FREE_GB;
  const cost =
    vcpu !== undefined && memoryGb !== undefined
      ? computeFargateCost({ vcpu, memoryGb, taskCount, hasPublicIp, ephemeralStorageGb })
      : null;

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">Fargate 비용</p>
      <div className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          vCPU
          <select
            value={vcpu ?? ""}
            onChange={(event) => {
              const nextVcpu = event.target.value === "" ? undefined : Number(event.target.value);
              const nextMemoryOptions = nextVcpu !== undefined ? getFargateMemoryOptionsGb(nextVcpu) : [];
              const nextMemoryGb = memoryGb !== undefined && nextMemoryOptions.includes(memoryGb) ? memoryGb : nextMemoryOptions[0];
              onUpdateUsageBasedCostSettings(elementInfo.id, { fargateVcpu: nextVcpu, fargateMemoryGb: nextMemoryGb });
            }}
            className="rounded border border-gray-300 px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          >
            <option value="">선택</option>
            {FARGATE_VALID_VCPU_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option} vCPU
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          메모리
          <select
            value={memoryGb ?? ""}
            disabled={vcpu === undefined}
            onChange={(event) =>
              onUpdateUsageBasedCostSettings(elementInfo.id, {
                fargateMemoryGb: event.target.value === "" ? undefined : Number(event.target.value),
              })
            }
            className="rounded border border-gray-300 px-2 py-1 text-sm disabled:opacity-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          >
            <option value="">선택</option>
            {memoryOptions.map((option) => (
              <option key={option} value={option}>
                {option}GB
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          태스크 수
          <input
            type="number"
            min={1}
            step={1}
            value={taskCount}
            onChange={(event) => onUpdateCapacitySettings(elementInfo.id, { instanceCount: normalizeInstanceCount(Number(event.target.value)) })}
            className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          퍼블릭 IPv4
          <input
            type="checkbox"
            checked={hasPublicIp}
            onChange={(event) => onUpdateUsageBasedCostSettings(elementInfo.id, { fargatePublicIp: event.target.checked })}
            className="h-4 w-4 rounded border-gray-300 dark:border-gray-600"
          />
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          임시 스토리지(GB)
          <input
            type="number"
            min={FARGATE_EPHEMERAL_STORAGE_FREE_GB}
            max={FARGATE_EPHEMERAL_STORAGE_MAX_GB}
            step={1}
            value={ephemeralStorageGb}
            onChange={(event) =>
              onUpdateUsageBasedCostSettings(elementInfo.id, { fargateEphemeralStorageGb: Number(event.target.value) })
            }
            className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>
        <p className="text-[11px] text-gray-400 dark:text-gray-500">
          기본 {FARGATE_EPHEMERAL_STORAGE_FREE_GB}GB까지 무료, 최대 {FARGATE_EPHEMERAL_STORAGE_MAX_GB}GB까지 설정할 수 있어요.
        </p>

        {!cost ? (
          <p className="text-[11px] text-gray-400 dark:text-gray-500">vCPU와 메모리를 고르면 비용을 계산할 수 있어요.</p>
        ) : (
          <div className="flex flex-col gap-1 border-t border-gray-100 pt-2 text-xs dark:border-gray-800">
            <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
              <span>vCPU-시간</span>
              <span>${formatMonthlyCostUsd(cost.vcpuMonthlyCostUsd)}</span>
            </div>
            <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
              <span>GB-시간</span>
              <span>${formatMonthlyCostUsd(cost.memoryMonthlyCostUsd)}</span>
            </div>
            {cost.publicIpMonthlyCostUsd > 0 && (
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span>퍼블릭 IPv4</span>
                <span>${formatMonthlyCostUsd(cost.publicIpMonthlyCostUsd)}</span>
              </div>
            )}
            {cost.ephemeralStorageMonthlyCostUsd > 0 && (
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span>임시 스토리지 초과분</span>
                <span>${formatMonthlyCostUsd(cost.ephemeralStorageMonthlyCostUsd)}</span>
              </div>
            )}
            <div className="mt-1 flex items-center justify-between border-t border-gray-100 pt-1 font-semibold text-gray-800 dark:border-gray-800 dark:text-gray-100">
              <span>월 예상 비용({taskCount}개 태스크)</span>
              <span>${formatMonthlyCostUsd(cost.monthlyCostUsd)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
