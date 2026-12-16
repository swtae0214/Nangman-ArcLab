"use client";

import { formatMonthlyCostUsd } from "../node-cost";
import type { SelectedElementInfo } from "../types";
import { computeKinesisDataStreamsCost, DEFAULT_KINESIS_AVG_RECORD_SIZE_KB } from "../usage-based-cost";

/**
 * 12단계: Kinesis Data Streams 전용 인스펙터(비용, On-Demand 모드만). 레코드 평균 크기(KB)는 NAT
 * Gateway의 호출당 평균 바이트와 같은 패턴 — 기본값을 제공하되 직접 바꿀 수 있다(성우 결정,
 * 2026-12-16). 컨슈머 수(조회 트래픽)는 이 노드에서 나가는 선의 개수로 자동 판단해서 여기선 읽기
 * 전용으로만 보여준다(SNS HTTP 구독자 자동 판단과 같은 설계).
 */
export function KinesisInspectorSection({
  elementInfo,
  consumerCount,
  onUpdateUsageBasedCostSettings,
}: {
  elementInfo: SelectedElementInfo;
  consumerCount: number;
  onUpdateUsageBasedCostSettings: (
    nodeId: string,
    patch: {
      kinesisAvgRecordSizeKb?: number;
    },
  ) => void;
}) {
  const isAvgRecordSizeDefault = elementInfo.kinesisAvgRecordSizeKb === undefined;
  const avgRecordSizeKb = elementInfo.kinesisAvgRecordSizeKb ?? DEFAULT_KINESIS_AVG_RECORD_SIZE_KB;
  const rps = elementInfo.computedRps;

  const cost = computeKinesisDataStreamsCost({ rps: rps ?? 0, avgRecordSizeKb, consumerCount });

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">Kinesis Data Streams 비용(On-Demand)</p>
      <div className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            레코드 평균 크기
            {isAvgRecordSizeDefault && (
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">기본값</span>
            )}
          </span>
          <span className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              step="any"
              value={avgRecordSizeKb}
              onChange={(event) => {
                const next = Number(event.target.value);
                onUpdateUsageBasedCostSettings(elementInfo.id, {
                  kinesisAvgRecordSizeKb: Number.isFinite(next) && next > 0 ? next : undefined,
                });
              }}
              className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
            KB
          </span>
        </label>

        <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
          <span>컨슈머 수(자동, 연결된 선 기준)</span>
          <span>{consumerCount}개</span>
        </div>

        <div className="flex flex-col gap-1 border-t border-gray-100 pt-2 text-xs dark:border-gray-800">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>스트림-시간 고정 요금</span>
            <span>${formatMonthlyCostUsd(cost.streamHourMonthlyCostUsd)}</span>
          </div>
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>수신(Incoming) 요금</span>
            <span>${formatMonthlyCostUsd(cost.incomingMonthlyCostUsd)}</span>
          </div>
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>조회(Outgoing) 요금</span>
            <span>${formatMonthlyCostUsd(cost.outgoingMonthlyCostUsd)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between border-t border-gray-100 pt-1 font-semibold text-gray-800 dark:border-gray-800 dark:text-gray-100">
            <span>월 예상 비용</span>
            <span>${formatMonthlyCostUsd(cost.monthlyCostUsd)}</span>
          </div>
          <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
            확장/장기 보관(기본 24시간 보관은 무료)·Enhanced Fan-Out 전용 처리량 요금은 반영되지 않았어요.
          </p>
        </div>
      </div>
    </div>
  );
}
