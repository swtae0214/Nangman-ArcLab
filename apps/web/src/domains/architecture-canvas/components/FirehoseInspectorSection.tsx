"use client";

import { formatMonthlyCostUsd } from "../node-cost";
import type { SelectedElementInfo } from "../types";
import {
  computeFirehoseCost,
  DEFAULT_FIREHOSE_AVG_RECORD_SIZE_KB,
  DEFAULT_FIREHOSE_BUFFER_SIZE_MB,
  DEFAULT_FIREHOSE_PARTITION_KEY_COUNT,
} from "../usage-based-cost";

/**
 * 13단계: Kinesis Data Firehose 전용 인스펙터(비용). 소스가 Direct PUT이든 Kinesis Data Streams든
 * 같은 요율이 적용돼서(성우와 합의, 2026-12-17) 소스 구분 입력은 두지 않는다. 포맷 변환·동적
 * 파티셔닝은 둘 다 기본 꺼짐인 선택 기능 — 동적 파티셔닝을 켜야만 파티션 키 개수/버퍼 크기/JQ 파서
 * 입력이 의미를 가진다.
 */
export function FirehoseInspectorSection({
  elementInfo,
  onUpdateUsageBasedCostSettings,
}: {
  elementInfo: SelectedElementInfo;
  onUpdateUsageBasedCostSettings: (
    nodeId: string,
    patch: {
      firehoseAvgRecordSizeKb?: number;
      firehoseFormatConversionEnabled?: boolean;
      firehoseDynamicPartitioningEnabled?: boolean;
      firehosePartitionKeyCount?: number;
      firehoseBufferSizeMb?: number;
      firehoseJqParserEnabled?: boolean;
    },
  ) => void;
}) {
  const isAvgRecordSizeDefault = elementInfo.firehoseAvgRecordSizeKb === undefined;
  const avgRecordSizeKb = elementInfo.firehoseAvgRecordSizeKb ?? DEFAULT_FIREHOSE_AVG_RECORD_SIZE_KB;
  const formatConversionEnabled = elementInfo.firehoseFormatConversionEnabled ?? false;
  const dynamicPartitioningEnabled = elementInfo.firehoseDynamicPartitioningEnabled ?? false;
  const isPartitionKeyCountDefault = elementInfo.firehosePartitionKeyCount === undefined;
  const partitionKeyCount = elementInfo.firehosePartitionKeyCount ?? DEFAULT_FIREHOSE_PARTITION_KEY_COUNT;
  const isBufferSizeDefault = elementInfo.firehoseBufferSizeMb === undefined;
  const bufferSizeMb = elementInfo.firehoseBufferSizeMb ?? DEFAULT_FIREHOSE_BUFFER_SIZE_MB;
  const jqParserEnabled = elementInfo.firehoseJqParserEnabled ?? false;
  const rps = elementInfo.computedRps;

  const cost = computeFirehoseCost({
    rps: rps ?? 0,
    avgRecordSizeKb,
    formatConversionEnabled,
    dynamicPartitioningEnabled,
    partitionKeyCount,
    bufferSizeMb,
    jqParserEnabled,
  });

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">Kinesis Data Firehose 비용</p>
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
                  firehoseAvgRecordSizeKb: Number.isFinite(next) && next > 0 ? next : undefined,
                });
              }}
              className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
            KB
          </span>
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span>포맷 변환(JSON→Parquet/ORC)</span>
          <input
            type="checkbox"
            checked={formatConversionEnabled}
            onChange={(event) =>
              onUpdateUsageBasedCostSettings(elementInfo.id, { firehoseFormatConversionEnabled: event.target.checked })
            }
          />
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span>동적 파티셔닝</span>
          <input
            type="checkbox"
            checked={dynamicPartitioningEnabled}
            onChange={(event) =>
              onUpdateUsageBasedCostSettings(elementInfo.id, { firehoseDynamicPartitioningEnabled: event.target.checked })
            }
          />
        </label>

        {dynamicPartitioningEnabled && (
          <div className="flex flex-col gap-2 border-l-2 border-gray-100 pl-2 dark:border-gray-800">
            <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
              <span className="flex items-center gap-1.5">
                파티션 키 개수
                {isPartitionKeyCountDefault && (
                  <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">기본값</span>
                )}
              </span>
              <input
                type="number"
                min={0}
                step="1"
                value={partitionKeyCount}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  onUpdateUsageBasedCostSettings(elementInfo.id, {
                    firehosePartitionKeyCount: Number.isFinite(next) && next >= 0 ? next : undefined,
                  });
                }}
                className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
              />
            </label>

            <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
              <span className="flex items-center gap-1.5">
                버퍼 크기
                {isBufferSizeDefault && (
                  <span className="rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500 dark:bg-gray-700 dark:text-gray-400">기본값</span>
                )}
              </span>
              <span className="flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={bufferSizeMb}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    onUpdateUsageBasedCostSettings(elementInfo.id, {
                      firehoseBufferSizeMb: Number.isFinite(next) && next >= 1 ? next : undefined,
                    });
                  }}
                  className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
                />
                MB
              </span>
            </label>

            <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
              <span>JQ 파서 사용</span>
              <input
                type="checkbox"
                checked={jqParserEnabled}
                onChange={(event) =>
                  onUpdateUsageBasedCostSettings(elementInfo.id, { firehoseJqParserEnabled: event.target.checked })
                }
              />
            </label>
          </div>
        )}

        <div className="flex flex-col gap-1 border-t border-gray-100 pt-2 text-xs dark:border-gray-800">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>수집(Ingestion) 요금</span>
            <span>${formatMonthlyCostUsd(cost.ingestionMonthlyCostUsd)}</span>
          </div>
          {formatConversionEnabled && (
            <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
              <span>포맷 변환 요금</span>
              <span>${formatMonthlyCostUsd(cost.formatConversionMonthlyCostUsd)}</span>
            </div>
          )}
          {dynamicPartitioningEnabled && (
            <>
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span>동적 파티셔닝(처리) 요금</span>
                <span>${formatMonthlyCostUsd(cost.dynamicPartitioningProcessingMonthlyCostUsd)}</span>
              </div>
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span>동적 파티셔닝(S3 객체 {cost.dynamicPartitioningObjectCount.toLocaleString("en-US")}개) 요금</span>
                <span>${formatMonthlyCostUsd(cost.dynamicPartitioningObjectMonthlyCostUsd)}</span>
              </div>
              {jqParserEnabled && (
                <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                  <span>JQ 파서 요금</span>
                  <span>${formatMonthlyCostUsd(cost.jqParserMonthlyCostUsd)}</span>
                </div>
              )}
            </>
          )}
          <div className="mt-1 flex items-center justify-between border-t border-gray-100 pt-1 font-semibold text-gray-800 dark:border-gray-800 dark:text-gray-100">
            <span>월 예상 비용</span>
            <span>${formatMonthlyCostUsd(cost.monthlyCostUsd)}</span>
          </div>
          <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
            소스가 Direct PUT이든 Kinesis Data Streams든 같은 요율이 적용돼요(계산상 구분 없음).
          </p>
        </div>
      </div>
    </div>
  );
}
