"use client";

import { formatMonthlyCostUsd } from "../node-cost";
import type { SelectedElementInfo } from "../types";
import {
  computeDynamoDbCost,
  DEFAULT_DYNAMODB_CONSISTENCY,
  DEFAULT_DYNAMODB_ITEM_SIZE_KB,
  DEFAULT_DYNAMODB_WRITE_RATIO_PERCENT,
} from "../usage-based-cost";

/**
 * 9단계: DYNAMODB 전용 인스펙터. On-Demand 모드만 다룬다(Provisioned는 범위 밖, 백로그) — 아이템
 * 크기·쓰기 비율·읽기 일관성은 App Runner의 동시성 필드와 같은 패턴으로 기본값을 제공하되 직접
 * 바꿀 수 있고, 스토리지(GB)는 하한값 원칙에 따라 비워두면 0으로 계산한다(성우 결정, 2026-12-16).
 */
export function DynamoDbInspectorSection({
  elementInfo,
  onUpdateUsageBasedCostSettings,
}: {
  elementInfo: SelectedElementInfo;
  onUpdateUsageBasedCostSettings: (
    nodeId: string,
    patch: {
      dynamoDbItemSizeKb?: number;
      dynamoDbWriteRatioPercent?: number;
      dynamoDbConsistency?: "EVENTUAL" | "STRONG";
      dynamoDbStorageGb?: number;
    },
  ) => void;
}) {
  const isItemSizeDefault = elementInfo.dynamoDbItemSizeKb === undefined;
  const itemSizeKb = elementInfo.dynamoDbItemSizeKb ?? DEFAULT_DYNAMODB_ITEM_SIZE_KB;
  const isWriteRatioDefault = elementInfo.dynamoDbWriteRatioPercent === undefined;
  const writeRatioPercent = elementInfo.dynamoDbWriteRatioPercent ?? DEFAULT_DYNAMODB_WRITE_RATIO_PERCENT;
  const isConsistencyDefault = elementInfo.dynamoDbConsistency === undefined;
  const consistency = elementInfo.dynamoDbConsistency ?? DEFAULT_DYNAMODB_CONSISTENCY;
  const storageGb = elementInfo.dynamoDbStorageGb;
  const rps = elementInfo.computedRps;

  const cost = computeDynamoDbCost({ rps: rps ?? 0, itemSizeKb, writeRatioPercent, consistency, storageGb });

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">DynamoDB 비용(On-Demand)</p>
      <div className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            아이템 크기(KB)
            {isItemSizeDefault && (
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">기본값</span>
            )}
          </span>
          <input
            type="number"
            min={0.1}
            step={0.1}
            value={itemSizeKb}
            onChange={(event) => {
              const next = Number(event.target.value);
              onUpdateUsageBasedCostSettings(elementInfo.id, {
                dynamoDbItemSizeKb: Number.isFinite(next) && next > 0 ? next : undefined,
              });
            }}
            className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            쓰기 비율(%)
            {isWriteRatioDefault && (
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">기본값</span>
            )}
          </span>
          <input
            type="number"
            min={0}
            max={100}
            step={1}
            value={writeRatioPercent}
            onChange={(event) => {
              const next = Number(event.target.value);
              onUpdateUsageBasedCostSettings(elementInfo.id, {
                dynamoDbWriteRatioPercent: Number.isFinite(next) && next >= 0 && next <= 100 ? next : undefined,
              });
            }}
            className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            읽기 일관성
            {isConsistencyDefault && (
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">기본값</span>
            )}
          </span>
          <select
            value={consistency}
            onChange={(event) =>
              onUpdateUsageBasedCostSettings(elementInfo.id, { dynamoDbConsistency: event.target.value as "EVENTUAL" | "STRONG" })
            }
            className="rounded border border-gray-300 px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          >
            <option value="EVENTUAL">최종 일관성(저렴)</option>
            <option value="STRONG">강한 일관성</option>
          </select>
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
                dynamoDbStorageGb: event.target.value === "" ? undefined : Number(event.target.value),
              })
            }
            className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>

        <div className="flex flex-col gap-1 border-t border-gray-100 pt-2 text-xs dark:border-gray-800">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>쓰기 요청 단위(WRU)</span>
            <span>${formatMonthlyCostUsd(cost.writeMonthlyCostUsd)}</span>
          </div>
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>읽기 요청 단위(RRU)</span>
            <span>${formatMonthlyCostUsd(cost.readMonthlyCostUsd)}</span>
          </div>
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>스토리지(25GB 무료 제외)</span>
            <span>${formatMonthlyCostUsd(cost.storageMonthlyCostUsd)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between border-t border-gray-100 pt-1 font-semibold text-gray-800 dark:border-gray-800 dark:text-gray-100">
            <span>월 예상 비용</span>
            <span>${formatMonthlyCostUsd(cost.monthlyCostUsd)}</span>
          </div>
          <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
            트랜잭션 읽기/쓰기·Provisioned 모드·백업·PITR·Streams·Global Tables 요금은 반영되지 않았어요.
          </p>
        </div>
      </div>
    </div>
  );
}
