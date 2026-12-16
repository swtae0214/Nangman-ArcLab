"use client";

import { formatMonthlyCostUsd } from "../node-cost";
import type { SelectedElementInfo } from "../types";
import { computeWafCost, DEFAULT_WAF_RULE_COUNT } from "../usage-based-cost";

/**
 * 11단계: WAF 전용 인스펙터(비용). 규칙 수(wafRuleCount)는 DynamoDB 아이템 크기/App Runner
 * 동시성 필드와 같은 패턴 — 기본값을 제공하되 직접 바꿀 수 있다(성우 결정, 2026-12-16).
 */
export function WafInspectorSection({
  elementInfo,
  onUpdateUsageBasedCostSettings,
}: {
  elementInfo: SelectedElementInfo;
  onUpdateUsageBasedCostSettings: (
    nodeId: string,
    patch: {
      wafRuleCount?: number;
    },
  ) => void;
}) {
  const isRuleCountDefault = elementInfo.wafRuleCount === undefined;
  const ruleCount = elementInfo.wafRuleCount ?? DEFAULT_WAF_RULE_COUNT;
  const rps = elementInfo.computedRps;

  const cost = computeWafCost({ rps: rps ?? 0, ruleCount });

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">WAF 비용</p>
      <div className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="flex items-center gap-1.5">
            규칙 수
            {isRuleCountDefault && (
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">기본값</span>
            )}
          </span>
          <input
            type="number"
            min={0}
            step={1}
            value={ruleCount}
            onChange={(event) => {
              const next = Number(event.target.value);
              onUpdateUsageBasedCostSettings(elementInfo.id, {
                wafRuleCount: Number.isFinite(next) && next >= 0 ? next : undefined,
              });
            }}
            className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>

        <div className="flex flex-col gap-1 border-t border-gray-100 pt-2 text-xs dark:border-gray-800">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>Web ACL 고정 요금</span>
            <span>${formatMonthlyCostUsd(cost.webAclMonthlyCostUsd)}</span>
          </div>
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>규칙 요금({ruleCount}개)</span>
            <span>${formatMonthlyCostUsd(cost.ruleMonthlyCostUsd)}</span>
          </div>
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>요청 처리 요금</span>
            <span>${formatMonthlyCostUsd(cost.requestMonthlyCostUsd)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between border-t border-gray-100 pt-1 font-semibold text-gray-800 dark:border-gray-800 dark:text-gray-100">
            <span>월 예상 비용</span>
            <span>${formatMonthlyCostUsd(cost.monthlyCostUsd)}</span>
          </div>
          <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
            Bot Control·계정 사기 방지(Fraud Control)·CAPTCHA/Challenge 추가 요금은 반영되지 않았어요.
          </p>
        </div>
      </div>
    </div>
  );
}
