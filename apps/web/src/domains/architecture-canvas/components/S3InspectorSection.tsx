"use client";

import { formatMonthlyCostUsd } from "../node-cost";
import type { SelectedElementInfo } from "../types";
import { computeS3Cost, DEFAULT_S3_PUT_RATIO_PERCENT, DEFAULT_S3_STORAGE_CLASS } from "../usage-based-cost";

/**
 * 10단계: S3 전용 인스펙터. 스토리지 클래스(Standard/Standard-IA/Glacier) 3개만 다룬다(One Zone-IA,
 * Glacier Instant Retrieval/Deep Archive, Intelligent-Tiering은 범위 밖) — PUT/COPY/POST/LIST
 * 비율은 App Runner의 동시성 필드와 같은 패턴으로 기본값을 제공하되 직접 바꿀 수 있고, 스토리지(GB)는
 * DynamoDB와 같은 하한값 원칙에 따라 비워두면 0으로 계산한다(성우 결정, 2026-12-16).
 */
export function S3InspectorSection({
  elementInfo,
  onUpdateUsageBasedCostSettings,
}: {
  elementInfo: SelectedElementInfo;
  onUpdateUsageBasedCostSettings: (
    nodeId: string,
    patch: {
      s3StorageClass?: "STANDARD" | "STANDARD_IA" | "GLACIER";
      s3PutRatioPercent?: number;
      s3StorageGb?: number;
    },
  ) => void;
}) {
  const isStorageClassDefault = elementInfo.s3StorageClass === undefined;
  const storageClass = elementInfo.s3StorageClass ?? DEFAULT_S3_STORAGE_CLASS;
  const isPutRatioDefault = elementInfo.s3PutRatioPercent === undefined;
  const putRatioPercent = elementInfo.s3PutRatioPercent ?? DEFAULT_S3_PUT_RATIO_PERCENT;
  const storageGb = elementInfo.s3StorageGb;
  const rps = elementInfo.computedRps;

  const cost = computeS3Cost({ rps: rps ?? 0, storageClass, putRatioPercent, storageGb });

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">S3 비용</p>
      <div className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            스토리지 클래스
            {isStorageClassDefault && (
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">기본값</span>
            )}
          </span>
          <select
            value={storageClass}
            onChange={(event) =>
              onUpdateUsageBasedCostSettings(elementInfo.id, {
                s3StorageClass: event.target.value as "STANDARD" | "STANDARD_IA" | "GLACIER",
              })
            }
            className="rounded border border-gray-300 px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          >
            <option value="STANDARD">Standard</option>
            <option value="STANDARD_IA">Standard-IA</option>
            <option value="GLACIER">Glacier</option>
          </select>
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            PUT/COPY/POST/LIST 비율(%)
            {isPutRatioDefault && (
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">기본값</span>
            )}
          </span>
          <input
            type="number"
            min={0}
            max={100}
            step={1}
            value={putRatioPercent}
            onChange={(event) => {
              const next = Number(event.target.value);
              onUpdateUsageBasedCostSettings(elementInfo.id, {
                s3PutRatioPercent: Number.isFinite(next) && next >= 0 && next <= 100 ? next : undefined,
              });
            }}
            className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          저장 데이터량(GB)
          <input
            type="number"
            min={0}
            step={1}
            value={storageGb ?? ""}
            placeholder="0"
            onChange={(event) =>
              onUpdateUsageBasedCostSettings(elementInfo.id, {
                s3StorageGb: event.target.value === "" ? undefined : Number(event.target.value),
              })
            }
            className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>

        <div className="flex flex-col gap-1 border-t border-gray-100 pt-2 text-xs dark:border-gray-800">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>요청(PUT/GET)</span>
            <span>${formatMonthlyCostUsd(cost.requestMonthlyCostUsd)}</span>
          </div>
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>스토리지</span>
            <span>${formatMonthlyCostUsd(cost.storageMonthlyCostUsd)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between border-t border-gray-100 pt-1 font-semibold text-gray-800 dark:border-gray-800 dark:text-gray-100">
            <span>월 예상 비용</span>
            <span>${formatMonthlyCostUsd(cost.monthlyCostUsd)}</span>
          </div>
          <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
            Glacier 검색(Retrieval) 요금·조기 삭제 수수료·버전 관리·복제·Intelligent-Tiering 요금은 반영되지 않았어요.
          </p>
        </div>
      </div>
    </div>
  );
}
