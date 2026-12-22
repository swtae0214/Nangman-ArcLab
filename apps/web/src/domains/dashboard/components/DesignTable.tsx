"use client";

import Link from "next/link";
import { useState } from "react";
import type { ArchitectureDashboardSummary, ComponentPresetCatalogItem } from "@nangman/shared-types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { shareArchitecture } from "@/lib/api";
import { formatRelativeTimeKo } from "@/lib/format-relative-time";
import { useDuplicateArchitecture, useRenameArchitecture } from "@/lib/use-architectures";
import { summarizeDesignCost } from "../dashboard-cost";
import { countDesignSeverities, isSampleDesign } from "../dashboard-filters";
import { ArchitectureCardMenu } from "./ArchitectureCardMenu";
import { RenameArchitectureDialog } from "./RenameArchitectureDialog";
import { SelectionCheckbox } from "./SelectionCheckbox";
import { SeverityChip } from "./SeverityChip";

/** 선택 모드일 때만 체크박스 열이 생겨서 그리드 칸 수가 하나 늘어난다 — 평소엔 화면이 복잡해지지 않게 숨긴다. */
const GRID_COLS = {
  normal: "grid-cols-[2.4fr_0.6fr_1.3fr_1.5fr_1fr_44px] max-[900px]:grid-cols-[minmax(0,1fr)_40px]",
  selecting: "grid-cols-[28px_2.4fr_0.6fr_1.3fr_1.5fr_1fr_44px] max-[900px]:grid-cols-[28px_minmax(0,1fr)_40px]",
};

function DesignRow({
  architecture,
  presets,
  isSelectionMode,
  isSelected,
  onToggleSelect,
  onDeleteRequest,
}: {
  architecture: ArchitectureDashboardSummary;
  presets: ComponentPresetCatalogItem[];
  isSelectionMode: boolean;
  isSelected: boolean;
  onToggleSelect: (id: string) => void;
  onDeleteRequest: (architecture: ArchitectureDashboardSummary) => void;
}) {
  const { critCount, warnCount, infoCount } = countDesignSeverities(architecture);
  const cost = summarizeDesignCost(architecture.graph, presets);
  const [isRenaming, setIsRenaming] = useState(false);
  const href = `/architectures/${architecture.id}`;

  const queryClient = useQueryClient();
  const renameArchitecture = useRenameArchitecture();
  const duplicateArchitecture = useDuplicateArchitecture();
  const copyShareLink = useMutation({
    mutationFn: () => shareArchitecture(architecture.id),
    onSuccess: (result) => {
      void navigator.clipboard.writeText(result.shareUrl);
      void queryClient.invalidateQueries({ queryKey: ["architectures"] });
    },
  });
  const handleCopyShareLink = () => {
    if (architecture.isPublic && architecture.shareToken) {
      void navigator.clipboard.writeText(`${window.location.origin}/shared/${architecture.shareToken}`);
      return;
    }
    copyShareLink.mutate();
  };

  return (
    <div
      className={`relative grid items-center gap-4 border-t px-5 py-3.5 first:border-t-0 max-[900px]:items-start max-[900px]:gap-x-3 max-[900px]:gap-y-1 max-[900px]:p-3.5 ${
        GRID_COLS[isSelectionMode ? "selecting" : "normal"]
      } ${isSelected ? "border-dash-accent bg-dash-panel" : "border-dash-line hover:bg-dash-hover"}`}
    >
      <Link
        href={href}
        className="col-span-full absolute inset-0 max-[900px]:col-span-full"
        aria-label={`${architecture.name} 열기`}
      />
      {isSelectionMode && (
        <div className="relative z-10 max-[900px]:row-start-1 max-[900px]:self-center">
          <SelectionCheckbox checked={isSelected} label={`${architecture.name} 선택`} onChange={() => onToggleSelect(architecture.id)} />
        </div>
      )}
      {/* pointer-events-none: 아래 깔린 전체 행 Link가 바로 위 콘텐츠에 가려 클릭을 못 받는 걸 막는다
          (형제 엘리먼트라 클릭 버블링으로는 해결 안 돼서, 시각적으로 위에 있는 쪽의 포인터 이벤트를
          꺼서 클릭이 그대로 Link까지 통과하게 한다). 메뉴 쪽은 그대로 둬서 독립적으로 클릭된다. */}
      <div
        className={`pointer-events-none flex min-w-0 items-center gap-2 max-[900px]:row-start-1 max-[900px]:self-center ${
          isSelectionMode ? "max-[900px]:col-start-2" : "max-[900px]:col-start-1"
        }`}
      >
        <span className="truncate text-[15px] text-dash-fg">{architecture.name}</span>
        {isSampleDesign(architecture) && (
          <span className="shrink-0 rounded-md bg-dash-accent-soft px-2 py-0.5 text-[12px] font-bold text-dash-accent">샘플</span>
        )}
      </div>
      <span className="pointer-events-none text-[15px] text-dash-fg-sub max-[900px]:hidden">{architecture.nodeCount}</span>
      <span
        className={`pointer-events-none font-jetbrains text-[14px] text-dash-fg max-[900px]:row-start-2 ${
          isSelectionMode ? "max-[900px]:col-start-2" : "max-[900px]:col-start-1"
        }`}
      >
        {cost.text}
      </span>
      <div
        className={`pointer-events-none flex flex-wrap items-center gap-2 max-[900px]:row-start-3 max-[900px]:mt-1 ${
          isSelectionMode ? "max-[900px]:col-start-2" : "max-[900px]:col-start-1"
        }`}
      >
        {cost.isEmpty ? (
          <span className="text-[13px] text-dash-fg-mute">노드를 추가하면 계산돼요</span>
        ) : critCount === 0 && warnCount === 0 && infoCount === 0 ? (
          <span className="text-[13px] font-bold text-dash-ok">✓ 확인할 점 없음</span>
        ) : (
          <>
            {critCount > 0 && <SeverityChip severity="CRITICAL" count={critCount} />}
            {warnCount > 0 && <SeverityChip severity="WARNING" count={warnCount} />}
            {infoCount > 0 && <SeverityChip severity="INFO" count={infoCount} />}
          </>
        )}
      </div>
      <span
        className={`pointer-events-none text-[15px] text-dash-fg-mute max-[900px]:row-start-4 max-[900px]:mt-1 max-[900px]:text-[13px] ${
          isSelectionMode ? "max-[900px]:col-start-2" : "max-[900px]:col-start-1"
        }`}
      >
        {formatRelativeTimeKo(architecture.updatedAt)}
      </span>
      <div
        className={`relative z-10 justify-self-end max-[900px]:row-start-1 ${
          isSelectionMode ? "max-[900px]:col-start-3" : "max-[900px]:col-start-2"
        }`}
      >
        <ArchitectureCardMenu
          href={href}
          onRename={() => setIsRenaming(true)}
          onDuplicate={() => duplicateArchitecture.mutate(architecture.id)}
          onCopyShareLink={handleCopyShareLink}
          onDeleteRequest={() => onDeleteRequest(architecture)}
        />
      </div>

      {isRenaming && (
        <RenameArchitectureDialog
          currentName={architecture.name}
          isRenaming={renameArchitecture.isPending}
          errorMessage={renameArchitecture.error?.message ?? null}
          onCancel={() => setIsRenaming(false)}
          onConfirm={(name) =>
            renameArchitecture.mutate({ id: architecture.id, name }, { onSuccess: () => setIsRenaming(false) })
          }
        />
      )}
    </div>
  );
}

interface DesignTableProps {
  architectures: ArchitectureDashboardSummary[];
  presets: ComponentPresetCatalogItem[];
  isSelectionMode: boolean;
  selectedIds: ReadonlySet<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onDeleteRequest: (architecture: ArchitectureDashboardSummary) => void;
}

/** docs/dashboard-redesign 목업의 표 보기. 900px 이하에서는 헤더를 숨기고 1열 카드형 목록으로 바뀐다. */
export function DesignTable({
  architectures,
  presets,
  isSelectionMode,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onDeleteRequest,
}: DesignTableProps) {
  const allSelected = architectures.length > 0 && architectures.every((architecture) => selectedIds.has(architecture.id));
  const someSelected = !allSelected && architectures.some((architecture) => selectedIds.has(architecture.id));

  return (
    <div role="table" aria-label="내 설계 목록" className="mt-6 rounded-[var(--radius-dash-card)] border border-dash-line bg-dash-card">
      <div
        role="row"
        className={`grid gap-4 rounded-t-[var(--radius-dash-card)] bg-dash-thumb px-5 py-3.5 text-[14px] font-bold text-dash-fg-sub max-[900px]:hidden ${
          GRID_COLS[isSelectionMode ? "selecting" : "normal"]
        }`}
      >
        {isSelectionMode && <SelectionCheckbox checked={allSelected} mixed={someSelected} label="전체 선택" onChange={onToggleSelectAll} />}
        <span>설계</span>
        <span>노드</span>
        <span>비용 (월, 하한값)</span>
        <span>확인할 점</span>
        <span>수정</span>
        <span />
      </div>
      {architectures.map((architecture) => (
        <DesignRow
          key={architecture.id}
          architecture={architecture}
          presets={presets}
          isSelectionMode={isSelectionMode}
          isSelected={selectedIds.has(architecture.id)}
          onToggleSelect={onToggleSelect}
          onDeleteRequest={onDeleteRequest}
        />
      ))}
    </div>
  );
}
