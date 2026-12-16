"use client";

import { formatMonthlyCostUsd } from "../node-cost";
import type { SelectedElementInfo } from "../types";
import { computeApiGatewayCost, DEFAULT_API_GATEWAY_TYPE, type ApiGatewayType } from "../usage-based-cost";

/**
 * 5단계: API_GATEWAY 전용 인스펙터. HTTP API와 REST API는 완전히 다른 요금 체계를 쓰기 때문에
 * (usage-based-cost.ts의 computeApiGatewayCost 참고) 사용자가 직접 고르게 한다 — 기본값은 AWS가
 * 새 API에 권장하는 HTTP API.
 */
export function ApiGatewayInspectorSection({
  elementInfo,
  onUpdateUsageBasedCostSettings,
}: {
  elementInfo: SelectedElementInfo;
  onUpdateUsageBasedCostSettings: (nodeId: string, patch: { apiGatewayType?: ApiGatewayType }) => void;
}) {
  const rps = elementInfo.computedRps;
  const isDefaultType = elementInfo.apiGatewayType === undefined;
  const apiType = elementInfo.apiGatewayType ?? DEFAULT_API_GATEWAY_TYPE;
  const cost = rps !== undefined ? computeApiGatewayCost({ rps, apiType }) : null;

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">API Gateway 비용</p>
      <div className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            API 종류
            {isDefaultType && (
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">
                기본값
              </span>
            )}
          </span>
          <select
            value={apiType}
            onChange={(event) => onUpdateUsageBasedCostSettings(elementInfo.id, { apiGatewayType: event.target.value as ApiGatewayType })}
            className="rounded border border-gray-300 px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          >
            <option value="HTTP">HTTP API</option>
            <option value="REST">REST API</option>
          </select>
        </label>

        {rps === undefined || !cost ? (
          <p className="text-[11px] text-gray-400 dark:text-gray-500">이 노드로 들어오는 트래픽 경로가 없어서 비용을 계산할 수 없어요.</p>
        ) : (
          <div className="flex flex-col gap-1 border-t border-gray-100 pt-2 text-xs dark:border-gray-800">
            <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
              <span>월 요청 수</span>
              <span>{Math.round(cost.monthlyRequests).toLocaleString()}건</span>
            </div>
            <div className="mt-1 flex items-center justify-between border-t border-gray-100 pt-1 font-semibold text-gray-800 dark:border-gray-800 dark:text-gray-100">
              <span>월 예상 비용</span>
              <span>${formatMonthlyCostUsd(cost.monthlyCostUsd)}</span>
            </div>
            <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
              WebSocket API·캐싱·Private API 요금과 무료 제공량(가입 후 12개월 한정)은 반영되지 않았어요.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
