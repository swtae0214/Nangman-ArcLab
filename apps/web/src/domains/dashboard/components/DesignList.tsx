"use client";

import type { ArchitectureDashboardSummary, ComponentPresetCatalogItem } from "@nangman/shared-types";
import { summarizeDesignCost } from "../dashboard-cost";
import { countDesignSeverities, isSampleDesign } from "../dashboard-filters";
import { formatRelativeTimeKo } from "@/lib/format-relative-time";
import { SelectionCheckbox } from "./SelectionCheckbox";
import { SeverityChip } from "./SeverityChip";

function DesignListRow({
  architecture,
  presets,
  isSelectionMode,
  isChecked,
  isDetailSelected,
  onToggleCheck,
  onSelectDetail,
  onOpen,
}: Readonly<{
  architecture: ArchitectureDashboardSummary;
  presets: ComponentPresetCatalogItem[];
  isSelectionMode: boolean;
  isChecked: boolean;
  isDetailSelected: boolean;
  onToggleCheck: (id: string) => void;
  onSelectDetail: (id: string) => void;
  onOpen: (id: string) => void;
}>) {
  const { critCount, warnCount, infoCount } = countDesignSeverities(architecture);
  const cost = summarizeDesignCost(architecture.graph, presets);

  return (
    <div
      role="option"
      aria-selected={isDetailSelected}
      tabIndex={isDetailSelected ? 0 : -1}
      onClick={() => onSelectDetail(architecture.id)}
      onDoubleClick={() => onOpen(architecture.id)}
      onKeyDown={(event) => {
        if (event.key === "Enter") onOpen(architecture.id);
      }}
      className={`flex cursor-pointer items-start gap-2.5 border-t border-dash-line px-4 py-3 first:border-t-0 ${
        isDetailSelected ? "bg-dash-panel" : "hover:bg-dash-hover"
      }`}
    >
      {isSelectionMode && (
        <div className="mt-0.5">
          <SelectionCheckbox checked={isChecked} label={`${architecture.name} 선택`} onChange={() => onToggleCheck(architecture.id)} />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[16px] font-semibold text-dash-fg">{architecture.name}</span>
          {isSampleDesign(architecture) && (
            <span className="shrink-0 rounded-md bg-dash-accent-soft px-1.5 py-0.5 text-[11px] font-bold text-dash-accent">샘플</span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-dash-fg-mute">
          <span>{formatRelativeTimeKo(architecture.updatedAt)} 수정</span>
          <span>·</span>
          <span className="font-jetbrains text-[12px]">{cost.text}</span>
          {critCount > 0 && <SeverityChip severity="CRITICAL" count={critCount} />}
          {warnCount > 0 && <SeverityChip severity="WARNING" count={warnCount} />}
          {infoCount > 0 && <SeverityChip severity="INFO" count={infoCount} />}
        </div>
      </div>
    </div>
  );
}

interface DesignListProps {
  architectures: ArchitectureDashboardSummary[];
  presets: ComponentPresetCatalogItem[];
  isSelectionMode: boolean;
  selectedIds: ReadonlySet<string>;
  onToggleSelect: (id: string) => void;
  detailId: string | null;
  onSelectDetail: (id: string) => void;
  onOpen: (id: string) => void;
  onStartBlank: () => void;
}

/** 목록+상세(split) 보기의 왼쪽 목록. 행 클릭은 오른쪽 상세만 바꾸고, 더블클릭/Enter만 편집기를 연다. */
export function DesignList({
  architectures,
  presets,
  isSelectionMode,
  selectedIds,
  onToggleSelect,
  detailId,
  onSelectDetail,
  onOpen,
  onStartBlank,
}: Readonly<DesignListProps>) {
  return (
    <div role="listbox" aria-label="내 설계 목록" className="rounded-[var(--radius-dash-card)] border border-dash-line bg-dash-card">
      {architectures.map((architecture) => (
        <DesignListRow
          key={architecture.id}
          architecture={architecture}
          presets={presets}
          isSelectionMode={isSelectionMode}
          isChecked={selectedIds.has(architecture.id)}
          isDetailSelected={detailId === architecture.id}
          onToggleCheck={onToggleSelect}
          onSelectDetail={onSelectDetail}
          onOpen={onOpen}
        />
      ))}
      <button
        type="button"
        onClick={onStartBlank}
        className="flex w-full items-center gap-2 border-t border-dashed border-dash-line-strong px-4 py-3 text-[14px] font-semibold text-dash-fg-sub hover:text-dash-accent"
      >
        <span className="text-[16px]">+</span> 빈 캔버스에서 시작
      </button>
    </div>
  );
}
