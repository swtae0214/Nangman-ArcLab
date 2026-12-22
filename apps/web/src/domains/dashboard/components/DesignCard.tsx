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

interface DesignCardProps {
  architecture: ArchitectureDashboardSummary;
  presets: ComponentPresetCatalogItem[];
  onDeleteRequest: (architecture: ArchitectureDashboardSummary) => void;
}

/** docs/dashboard-redesign 목업의 카드 보기 한 칸. */
export function DesignCard({ architecture, presets, onDeleteRequest }: DesignCardProps) {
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
    <div className="group relative rounded-[var(--radius-dash-card)] border border-dash-line bg-dash-card transition-[border-color,box-shadow] focus-within:border-dash-accent focus-within:shadow-[0_0_0_3px_var(--color-dash-accent-soft)] hover:border-dash-accent hover:shadow-[0_0_0_3px_var(--color-dash-accent-soft)]">
      {/* 메뉴는 카드 링크의 형제로 올려서(절대 위치), Link(<a>) 안에 메뉴의 "열기" Link가 중첩되는
          걸 막는다 — <a> 안에 또 <a>가 들어가면 안 된다. 카드 자체엔 overflow-hidden을 두지 않는다
          (두면 드롭다운 메뉴가 카드 경계에서 잘려서 "삭제" 항목까지 보이지 않는 버그가 생긴다) —
          대신 둥근 모서리 클리핑은 썸네일 쪽에만 둔다. */}
      <div className="absolute right-3 top-37 z-10">
        <ArchitectureCardMenu
          href={href}
          onRename={() => setIsRenaming(true)}
          onDuplicate={() => duplicateArchitecture.mutate(architecture.id)}
          onCopyShareLink={handleCopyShareLink}
          onDeleteRequest={() => onDeleteRequest(architecture)}
        />
      </div>
      <Link href={href} className="block focus:outline-none" aria-label={`${architecture.name} 열기`}>
        <div className="h-35 overflow-hidden rounded-t-[var(--radius-dash-card)] border-b border-dash-line bg-[image:radial-gradient(var(--color-dash-dot)_1px,transparent_1px)] bg-dash-thumb [background-size:16px_16px]">
          <div className="h-full p-2">
            <ArchitecturePreview graph={architecture.graph} />
          </div>
        </div>
        <div className="px-3.5 pb-[18px] pt-4">
          <div className="flex min-w-0 items-center gap-2 pr-9">
            <span className="truncate text-[18px] font-bold text-dash-fg">{architecture.name}</span>
            {isSampleDesign(architecture) && (
              <span className="shrink-0 rounded-md bg-dash-accent-soft px-2 py-0.5 text-[12px] font-bold text-dash-accent">샘플</span>
            )}
          </div>
          <div className="mt-0.5 text-[14px] text-dash-fg-mute">
            노드 {architecture.nodeCount} · {formatRelativeTimeKo(architecture.updatedAt)} 수정
          </div>
          <div className="mt-3.5 font-jetbrains text-[17px] font-bold text-dash-fg">{cost.text}</div>
          <div className="mt-3 flex min-h-7 flex-wrap items-center gap-2">
            {cost.isEmpty ? (
              <span className="text-[14px] text-dash-fg-mute">노드를 추가하면 계산돼요</span>
            ) : critCount === 0 && warnCount === 0 && infoCount === 0 ? (
              <span className="text-[14px] font-bold text-dash-ok">✓ 확인할 점 없음</span>
            ) : (
              <>
                {critCount > 0 && <SeverityChip severity="CRITICAL" count={critCount} />}
                {warnCount > 0 && <SeverityChip severity="WARNING" count={warnCount} />}
                {infoCount > 0 && <SeverityChip severity="INFO" count={infoCount} />}
              </>
            )}
          </div>
        </div>
      </Link>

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
