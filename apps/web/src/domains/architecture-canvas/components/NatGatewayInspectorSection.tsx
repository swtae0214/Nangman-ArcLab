"use client";

import { formatMonthlyCostUsd } from "../node-cost";
import type { SelectedElementInfo } from "../types";
import { computeNatGatewayCost, DEFAULT_NAT_AVG_PAYLOAD_KB_PER_CALL } from "../usage-based-cost";

/**
 * 3단계: NAT Gateway 전용 인스펙터 — "호출당 평균 처리 바이트(요청+응답 합계)"만 입력받고, 나머지
 * (처리량·요금)는 이 노드로 들어오는 RPS(node.in, 트래픽 전파 엔진 계산값)로 자동 계산한다. CDN의
 * entryAvgResponseSizeKb(사용자에게 나가는 응답 크기)와는 다른 값이다 — NAT를 지나는 건 프라이빗
 * 서브넷의 서버가 밖으로 거는 호출이라, 전역 응답 크기를 재사용하지 않고 이 노드 전용 입력을 따로
 * 둔다(성우 피드백, 2026-12-09).
 */
export function NatGatewayInspectorSection({
  elementInfo,
  onUpdateUsageBasedCostSettings,
}: {
  elementInfo: SelectedElementInfo;
  onUpdateUsageBasedCostSettings: (nodeId: string, patch: { natAvgPayloadKbPerCall?: number }) => void;
}) {
  const rps = elementInfo.computedRps ?? 0;
  const isNoTraffic = rps === 0;
  const avgPayloadKbPerCall = elementInfo.natAvgPayloadKbPerCall ?? DEFAULT_NAT_AVG_PAYLOAD_KB_PER_CALL;
  const isDefaultPayload = elementInfo.natAvgPayloadKbPerCall === undefined;
  const cost = computeNatGatewayCost({ rps, avgPayloadKbPerCall });

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">NAT Gateway 비용</p>
      <div className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            호출당 평균 처리 바이트(요청+응답 합계)
            {isDefaultPayload && (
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
              value={avgPayloadKbPerCall}
              onChange={(event) =>
                onUpdateUsageBasedCostSettings(elementInfo.id, {
                  natAvgPayloadKbPerCall: event.target.value === "" ? undefined : Number(event.target.value),
                })
              }
              className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
            KB
          </span>
        </label>

        <div className="flex flex-col gap-1 border-t border-gray-100 pt-2 text-xs dark:border-gray-800">
          {isNoTraffic && (
            <p className="rounded bg-amber-50 px-1.5 py-1 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              트래픽 연결 없음: 처리량 0, 시간당 요금만 반영
            </p>
          )}
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>월 처리량(가정)</span>
            <span>{cost.monthlyProcessedGb.toLocaleString()}GB</span>
          </div>
          <div className="flex items-center justify-between font-medium text-gray-700 dark:text-gray-200">
            <span>시간당 요금</span>
            <span>${cost.hourlyMonthlyCostUsd.toFixed(2)}</span>
          </div>
          <div className="flex items-center justify-between font-medium text-gray-700 dark:text-gray-200">
            <span>데이터 처리 요금</span>
            <span>${cost.dataProcessingMonthlyCostUsd.toFixed(2)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between border-t border-gray-100 pt-1 font-semibold text-gray-800 dark:border-gray-800 dark:text-gray-100">
            <span>월 예상 비용</span>
            <span>${formatMonthlyCostUsd(cost.monthlyCostUsd)}</span>
          </div>
          <p className="mt-1 text-[11px] text-gray-400 dark:text-gray-500">
            AZ 간 전송 요금·인터넷 데이터 전송(Out) 요금은 미반영이에요(NAT 처리 요금과 별개).
          </p>
        </div>
      </div>
    </div>
  );
}
