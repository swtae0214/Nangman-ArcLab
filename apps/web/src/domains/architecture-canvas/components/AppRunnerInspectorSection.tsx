"use client";

import { formatMonthlyCostUsd } from "../node-cost";
import type { SelectedElementInfo } from "../types";
import {
  APP_RUNNER_VALID_VCPU_OPTIONS,
  computeAppRunnerCost,
  DEFAULT_APP_RUNNER_MAX_CONCURRENCY,
  DEFAULT_APP_RUNNER_MIN_INSTANCE_COUNT,
  getAppRunnerMemoryOptionsGb,
} from "../usage-based-cost";

/**
 * 13단계: APP_RUNNER 전용 인스펙터. App Runner는 ECS/Elastic Beanstalk처럼 "인스턴스 노드를
 * 여러 개 그려서 ASG로 묶는" 방식이 아니라(그런 EC2 Auto Scaling Group 자체가 없다), 서비스
 * 하나당 박스 하나만 그리고 이 숫자로 최소 용량을 나타낸다 — 실제 AWS 콘솔의 min size 설정과 같다.
 * 7단계: Fargate처럼 vCPU/메모리 고정 조합을 직접 고르는 비용 입력도 여기서 같이 받는다 — 동시성
 * (인스턴스당 최대 동시 요청 수)은 AWS 콘솔 기본값(80)을 비워두면 그대로 쓰고, 직접 바꿀 수도 있다
 * (성우 결정, 2026-12-16).
 */
export function AppRunnerInspectorSection({
  elementInfo,
  onUpdateRedundancySettings,
  onUpdateUsageBasedCostSettings,
}: {
  elementInfo: SelectedElementInfo;
  onUpdateRedundancySettings: (nodeId: string, patch: { appRunnerMinInstanceCount?: number }) => void;
  onUpdateUsageBasedCostSettings: (
    nodeId: string,
    patch: { appRunnerVcpu?: number; appRunnerMemoryGb?: number; appRunnerMaxConcurrency?: number },
  ) => void;
}) {
  const isMinInstanceDefault = elementInfo.appRunnerMinInstanceCount === undefined;
  const minInstanceCount = elementInfo.appRunnerMinInstanceCount ?? DEFAULT_APP_RUNNER_MIN_INSTANCE_COUNT;

  const vcpu = elementInfo.appRunnerVcpu;
  const memoryOptions = vcpu !== undefined ? getAppRunnerMemoryOptionsGb(vcpu) : [];
  const memoryGb = elementInfo.appRunnerMemoryGb;
  const isConcurrencyDefault = elementInfo.appRunnerMaxConcurrency === undefined;
  const maxConcurrency = elementInfo.appRunnerMaxConcurrency ?? DEFAULT_APP_RUNNER_MAX_CONCURRENCY;
  const rps = elementInfo.computedRps;
  const cost =
    vcpu !== undefined && memoryGb !== undefined
      ? computeAppRunnerCost({ rps: rps ?? 0, vcpu, memoryGb, minInstanceCount, maxConcurrency })
      : null;

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">App Runner 비용</p>
        <div className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
          <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
            vCPU
            <select
              value={vcpu ?? ""}
              onChange={(event) => {
                const nextVcpu = event.target.value === "" ? undefined : Number(event.target.value);
                const nextMemoryOptions = nextVcpu !== undefined ? getAppRunnerMemoryOptionsGb(nextVcpu) : [];
                const nextMemoryGb = memoryGb !== undefined && nextMemoryOptions.includes(memoryGb) ? memoryGb : nextMemoryOptions[0];
                onUpdateUsageBasedCostSettings(elementInfo.id, { appRunnerVcpu: nextVcpu, appRunnerMemoryGb: nextMemoryGb });
              }}
              className="rounded border border-gray-300 px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            >
              <option value="">선택</option>
              {APP_RUNNER_VALID_VCPU_OPTIONS.map((option) => (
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
                  appRunnerMemoryGb: event.target.value === "" ? undefined : Number(event.target.value),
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
            <span className="flex items-center gap-1.5">
              동시성(req/인스턴스)
              {isConcurrencyDefault && (
                <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">
                  기본값
                </span>
              )}
            </span>
            <input
              type="number"
              min={1}
              step={1}
              value={maxConcurrency}
              onChange={(event) => {
                const next = Number(event.target.value);
                onUpdateUsageBasedCostSettings(elementInfo.id, {
                  appRunnerMaxConcurrency: Number.isFinite(next) && next >= 1 ? next : undefined,
                });
              }}
              className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
          </label>

          {!cost ? (
            <p className="text-[11px] text-gray-400 dark:text-gray-500">vCPU와 메모리를 고르면 비용을 계산할 수 있어요.</p>
          ) : (
            <div className="flex flex-col gap-1 border-t border-gray-100 pt-2 text-xs dark:border-gray-800">
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span>vCPU-시간(처리 중 {cost.activeInstanceCount}개)</span>
                <span>${formatMonthlyCostUsd(cost.vcpuMonthlyCostUsd)}</span>
              </div>
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span>GB-시간(최소 {cost.billedMemoryInstanceCount}개)</span>
                <span>${formatMonthlyCostUsd(cost.memoryMonthlyCostUsd)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between border-t border-gray-100 pt-1 font-semibold text-gray-800 dark:border-gray-800 dark:text-gray-100">
                <span>월 예상 비용</span>
                <span>${formatMonthlyCostUsd(cost.monthlyCostUsd)}</span>
              </div>
              <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                빌드 시간·자동 배포 월 고정 요금은 반영되지 않았어요.
              </p>
            </div>
          )}
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">이중화</p>
        <div className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
          <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
            <span className="flex items-center gap-1.5">
              최소 인스턴스 수
              {isMinInstanceDefault && (
                <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">
                  기본값
                </span>
              )}
            </span>
            <input
              type="number"
              min={1}
              step={1}
              value={minInstanceCount}
              onChange={(event) => {
                const next = Number(event.target.value);
                onUpdateRedundancySettings(elementInfo.id, {
                  appRunnerMinInstanceCount: Number.isFinite(next) && next >= 1 ? next : 1,
                });
              }}
              className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
          </label>
          <p className="text-[11px] text-gray-400 dark:text-gray-500">
            App Runner 자체 오토스케일링 설정의 최소 인스턴스 수예요(EC2 Auto Scaling Group이 아니에요). 트래픽이 없어도
            이 인스턴스들의 메모리 요금은 계속 붙어요.
          </p>
        </div>
      </div>
    </div>
  );
}
