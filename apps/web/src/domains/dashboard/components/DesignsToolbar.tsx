"use client";

import { SEVERITY_LABEL, SEVERITY_ORDER } from "@/lib/severity-colors";
import type { DesignFilter, DesignFilterCounts, DesignSort } from "../dashboard-filters";
import type { DesignsViewMode } from "../hooks/use-designs-view-mode";

// 심각도 축(전체/심각/경고/정보)은 severity-colors.ts의 SEVERITY_ORDER/SEVERITY_LABEL을 그대로
// 따른다 — 랜딩·에디터의 검증 규칙과 같은 3단계 기준이라야 일관돼서, 여기서만 따로 "심각 있음/
// 경고만" 같은 기준을 만들지 않는다.
const FILTER_OPTIONS: { value: DesignFilter; label: string }[] = [
  { value: "all", label: "전체" },
  ...SEVERITY_ORDER.map((severity) => ({ value: severity, label: SEVERITY_LABEL[severity] })),
];

const SORT_OPTIONS: { value: DesignSort; label: string }[] = [
  { value: "recent", label: "최근 수정순" },
  { value: "name", label: "이름순" },
  { value: "cost", label: "비용 높은순" },
  { value: "issue", label: "확인할 점 많은순" },
];

interface DesignsToolbarProps {
  counts: DesignFilterCounts;
  filter: DesignFilter;
  onFilterChange: (filter: DesignFilter) => void;
  view: DesignsViewMode;
  onViewChange: (view: DesignsViewMode) => void;
  sort: DesignSort;
  onSortChange: (sort: DesignSort) => void;
}

/** docs/dashboard-redesign 목업의 도구 줄 — 필터 칩 / 보기 전환(목록+상세·표) / 정렬. */
export function DesignsToolbar({ counts, filter, onFilterChange, view, onViewChange, sort, onSortChange }: Readonly<DesignsToolbarProps>) {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
      <div role="group" aria-label="필터" className="flex flex-wrap gap-2">
        {FILTER_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={filter === option.value}
            onClick={() => onFilterChange(option.value)}
            className={`h-9 rounded-full border px-4 text-[14px] ${
              filter === option.value
                ? "border-dash-accent bg-dash-accent-soft font-bold text-dash-accent"
                : "border-dash-line-strong text-dash-fg-sub hover:bg-dash-hover"
            }`}
          >
            {option.label} {counts[option.value]}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <div role="group" aria-label="보기 방식" className="inline-flex overflow-hidden rounded-xl border border-dash-line-strong">
          <button
            type="button"
            aria-pressed={view === "split"}
            onClick={() => onViewChange("split")}
            className={`h-10 px-4 text-[14px] ${view === "split" ? "bg-dash-accent-soft font-bold text-dash-accent" : "text-dash-fg-sub"}`}
          >
            목록+상세
          </button>
          <button
            type="button"
            aria-pressed={view === "table"}
            onClick={() => onViewChange("table")}
            className={`h-10 px-4 text-[14px] ${view === "table" ? "bg-dash-accent-soft font-bold text-dash-accent" : "text-dash-fg-sub"}`}
          >
            표
          </button>
        </div>
        <select
          aria-label="정렬"
          value={sort}
          onChange={(event) => onSortChange(event.target.value as DesignSort)}
          className="h-10 rounded-xl border border-dash-line-strong bg-dash-card px-3 text-[14px] text-dash-fg"
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
