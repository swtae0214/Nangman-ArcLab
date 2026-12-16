"use client";

import { formatMonthlyCostUsd } from "../node-cost";
import type { SelectedElementInfo } from "../types";
import { computeSqsCost, DEFAULT_SQS_QUEUE_TYPE, DEFAULT_SQS_REQUESTS_PER_MESSAGE } from "../usage-based-cost";

/**
 * 10단계: SQS 전용 인스펙터(비용). 큐 종류(Standard/FIFO)와 메시지 1건당 평균 API 요청 수(기본값
 * 3건 = Send+Receive+Delete)는 App Runner 동시성 필드와 같은 패턴 — 기본값을 제공하되 직접 바꿀 수
 * 있다(성우 결정, 2026-12-16). 컨슈머 처리 능력(queueConsumerThroughputRps, 13단계)은 시뮬레이션
 * 용량 설정이라 이 비용 인스펙터와는 다른 섹션이다.
 */
export function SqsInspectorSection({
  elementInfo,
  onUpdateUsageBasedCostSettings,
}: {
  elementInfo: SelectedElementInfo;
  onUpdateUsageBasedCostSettings: (
    nodeId: string,
    patch: {
      sqsQueueType?: "STANDARD" | "FIFO";
      sqsRequestsPerMessage?: number;
    },
  ) => void;
}) {
  const isQueueTypeDefault = elementInfo.sqsQueueType === undefined;
  const queueType = elementInfo.sqsQueueType ?? DEFAULT_SQS_QUEUE_TYPE;
  const isRequestsPerMessageDefault = elementInfo.sqsRequestsPerMessage === undefined;
  const requestsPerMessage = elementInfo.sqsRequestsPerMessage ?? DEFAULT_SQS_REQUESTS_PER_MESSAGE;
  const messageRps = elementInfo.computedRps;

  const cost = computeSqsCost({ messageRps: messageRps ?? 0, queueType, requestsPerMessage });

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">SQS 비용</p>
      <div className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            큐 종류
            {isQueueTypeDefault && (
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">기본값</span>
            )}
          </span>
          <select
            value={queueType}
            onChange={(event) => onUpdateUsageBasedCostSettings(elementInfo.id, { sqsQueueType: event.target.value as "STANDARD" | "FIFO" })}
            className="rounded border border-gray-300 px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          >
            <option value="STANDARD">Standard</option>
            <option value="FIFO">FIFO</option>
          </select>
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            메시지당 요청 수
            {isRequestsPerMessageDefault && (
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">기본값</span>
            )}
          </span>
          <input
            type="number"
            min={1}
            step={1}
            value={requestsPerMessage}
            onChange={(event) => {
              const next = Number(event.target.value);
              onUpdateUsageBasedCostSettings(elementInfo.id, {
                sqsRequestsPerMessage: Number.isFinite(next) && next > 0 ? next : undefined,
              });
            }}
            className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>

        <div className="flex flex-col gap-1 border-t border-gray-100 pt-2 text-xs dark:border-gray-800">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>요청(무료 제공량 월 100만 건 제외)</span>
            <span>${formatMonthlyCostUsd(cost.monthlyCostUsd)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between border-t border-gray-100 pt-1 font-semibold text-gray-800 dark:border-gray-800 dark:text-gray-100">
            <span>월 예상 비용</span>
            <span>${formatMonthlyCostUsd(cost.monthlyCostUsd)}</span>
          </div>
          <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
            긴 폴링 요금 차이·FIFO 하이 처리량 모드·데이터 전송 요금은 반영되지 않았어요.
          </p>
        </div>
      </div>
    </div>
  );
}
