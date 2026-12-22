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
import { ArchitecturePreview } from "./ArchitecturePreview";
import { RenameArchitectureDialog } from "./RenameArchitectureDialog";
import { SeverityChip } from "./SeverityChip";

function DesignRow({
  architecture,
  presets,
  onDeleteRequest,
}: {
  architecture: ArchitectureDashboardSummary;
  presets: ComponentPresetCatalogItem[];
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
    <div className="relative grid grid-cols-[2.4fr_0.6fr_1.3fr_1.5fr_1fr_44px] items-center gap-4 border-t border-dash-line px-5 py-3.5 first:border-t-0 hover:bg-dash-hover max-[900px]:grid-cols-[84px_minmax(0,1fr)_40px] max-[900px]:items-start max-[900px]:gap-x-3 max-[900px]:gap-y-1 max-[900px]:p-3.5">
      <Link
        href={href}
        className="col-span-full absolute inset-0 max-[900px]:col-span-full"
        aria-label={`${architecture.name} 열기`}
      />
      {/* pointer-events-none: 아래 깔린 전체 행 Link가 바로 위 콘텐츠에 가려 클릭을 못 받는 걸 막는다
          (형제 엘리먼트라 클릭 버블링으로는 해결 안 돼서, 시각적으로 위에 있는 쪽의 포인터 이벤트를
          꺼서 클릭이 그대로 Link까지 통과하게 한다). 메뉴 쪽은 그대로 둬서 독립적으로 클릭된다. */}
      <div className="pointer-events-none flex min-w-0 items-center gap-4 max-[900px]:contents">
        <div className="h-[66px] w-[132px] shrink-0 overflow-hidden rounded-lg border border-dash-line max-[900px]:col-start-1 max-[900px]:row-span-4 max-[900px]:row-start-1 max-[900px]:h-14 max-[900px]:w-21">
          <ArchitecturePreview graph={architecture.graph} />
        </div>
        <div className="flex min-w-0 items-center gap-2 max-[900px]:col-start-2 max-[900px]:row-start-1 max-[900px]:self-center">
          <span className="truncate text-[15px] text-dash-fg">{architecture.name}</span>
          {isSampleDesign(architecture) && (
            <span className="shrink-0 rounded-md bg-dash-accent-soft px-2 py-0.5 text-[12px] font-bold text-dash-accent">샘플</span>
          )}
        </div>
      </div>
      <span className="pointer-events-none text-[15px] text-dash-fg-sub max-[900px]:hidden">{architecture.nodeCount}</span>
      <span className="pointer-events-none font-jetbrains text-[16px] font-bold text-dash-fg max-[900px]:col-start-2 max-[900px]:row-start-2 max-[900px]:text-[14px]">
        {cost.text}
      </span>
      <div className="pointer-events-none flex flex-wrap items-center gap-2 max-[900px]:col-start-2 max-[900px]:row-start-3 max-[900px]:mt-1">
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
      <span className="pointer-events-none text-[15px] text-dash-fg-mute max-[900px]:col-start-2 max-[900px]:row-start-4 max-[900px]:mt-1 max-[900px]:text-[13px]">
        {formatRelativeTimeKo(architecture.updatedAt)}
      </span>
      <div className="relative z-10 justify-self-end max-[900px]:col-start-3 max-[900px]:row-start-1">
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
  onDeleteRequest: (architecture: ArchitectureDashboardSummary) => void;
}

/** docs/dashboard-redesign 목업의 표 보기. 900px 이하에서는 헤더를 숨기고 1열 카드형 목록으로 바뀐다. */
export function DesignTable({ architectures, presets, onDeleteRequest }: DesignTableProps) {
  return (
    <div role="table" aria-label="내 설계 목록" className="mt-6 rounded-[var(--radius-dash-card)] border border-dash-line bg-dash-card">
      <div
        role="row"
        className="grid grid-cols-[2.4fr_0.6fr_1.3fr_1.5fr_1fr_44px] gap-4 rounded-t-[var(--radius-dash-card)] bg-dash-thumb px-5 py-3.5 text-[14px] font-bold text-dash-fg-sub max-[900px]:hidden"
      >
        <span>설계</span>
        <span>노드</span>
        <span>비용 (월, 하한값)</span>
        <span>확인할 점</span>
        <span>수정</span>
        <span />
      </div>
      {architectures.map((architecture) => (
        <DesignRow key={architecture.id} architecture={architecture} presets={presets} onDeleteRequest={onDeleteRequest} />
      ))}
    </div>
  );
}
