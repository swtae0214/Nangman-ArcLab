"use client";

import Link from "next/link";
import { useState } from "react";
import type { ArchitectureDashboardSummary, ComponentPresetCatalogItem, RuleSeverity } from "@nangman/shared-types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { shareArchitecture } from "@/lib/api";
import { formatRelativeTimeKo } from "@/lib/format-relative-time";
import { SEVERITY_LABEL } from "@/lib/severity-colors";
import { useDuplicateArchitecture, useRenameArchitecture } from "@/lib/use-architectures";
import { summarizeDesignCost } from "../dashboard-cost";
import { isSampleDesign } from "../dashboard-filters";
import { ArchitectureCardMenu } from "./ArchitectureCardMenu";
import { ArchitecturePreview } from "./ArchitecturePreview";
import { RenameArchitectureDialog } from "./RenameArchitectureDialog";

const DOT_CLASS: Record<RuleSeverity, string> = {
  CRITICAL: "bg-dash-sev-critical",
  WARNING: "bg-dash-sev-warning",
  INFO: "bg-dash-sev-info",
};

const TEXT_CLASS: Record<RuleSeverity, string> = {
  CRITICAL: "text-dash-sev-critical",
  WARNING: "text-dash-sev-warning",
  INFO: "text-dash-sev-info",
};

interface DesignDetailPanelProps {
  architecture: ArchitectureDashboardSummary;
  presets: ComponentPresetCatalogItem[];
  onDeleteRequest: (architecture: ArchitectureDashboardSummary) => void;
}

/** 목록+상세(split) 보기의 오른쪽 상세 패널 — 미리보기, 비용, 확인할 점 목록, 이름 바꾸기/캔버스 열기. */
export function DesignDetailPanel({ architecture, presets, onDeleteRequest }: DesignDetailPanelProps) {
  const [isRenaming, setIsRenaming] = useState(false);
  const cost = summarizeDesignCost(architecture.graph, presets);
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
    <div className="sticky top-6 rounded-[var(--radius-dash-panel)] border border-dash-line bg-dash-panel">
      <div className="h-44 overflow-hidden rounded-t-[var(--radius-dash-panel)] border-b border-dash-line bg-[image:radial-gradient(var(--color-dash-dot)_1px,transparent_1px)] bg-dash-thumb [background-size:16px_16px]">
        <div className="h-full p-3">
          <ArchitecturePreview graph={architecture.graph} />
        </div>
      </div>

      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate text-[19px] font-bold text-dash-fg">{architecture.name}</h2>
            {isSampleDesign(architecture) && (
              <span className="shrink-0 rounded-md bg-dash-accent-soft px-2 py-0.5 text-[12px] font-bold text-dash-accent">샘플</span>
            )}
          </div>
          <span className="shrink-0 font-jetbrains text-[16px] text-dash-fg">{cost.text}</span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="text-[13px] text-dash-fg-mute">
            노드 {architecture.nodeCount} · {formatRelativeTimeKo(architecture.updatedAt)} 수정
          </p>
          <ArchitectureCardMenu
            href={href}
            onRename={() => setIsRenaming(true)}
            onDuplicate={() => duplicateArchitecture.mutate(architecture.id)}
            onCopyShareLink={handleCopyShareLink}
            onDeleteRequest={() => onDeleteRequest(architecture)}
          />
        </div>

        <div className="mt-4 border-t border-dash-line pt-4">
          {architecture.validation.failedRules.length === 0 ? (
            <p className="text-[13px] font-bold text-dash-ok">✓ 지금 규칙으로는 확인할 점이 없어요</p>
          ) : (
            <>
              <p className="mb-2 text-[13px] font-bold text-dash-fg-sub">확인할 점 {architecture.validation.failedRules.length}건</p>
              <ul className="flex flex-col gap-1.5">
                {architecture.validation.failedRules.map((rule) => (
                  <li key={rule.ruleCode} className="flex items-center gap-2 rounded-[var(--radius-dash-control)] bg-dash-row px-3 py-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${DOT_CLASS[rule.severity]}`} aria-hidden="true" />
                    <span className={`shrink-0 text-[12px] font-bold ${TEXT_CLASS[rule.severity]}`}>{SEVERITY_LABEL[rule.severity]}</span>
                    <span className="shrink-0 font-jetbrains text-[12px] text-dash-fg-mute">{rule.ruleCode}</span>
                    <span className="truncate text-[13px] text-dash-fg-sub">{rule.name}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="mt-4 flex items-center justify-end gap-2 border-t border-dash-line pt-4">
          <Link
            href={href}
            className="flex h-10 items-center rounded-xl bg-dash-accent px-4 text-[14px] font-bold text-dash-on-accent hover:brightness-110"
          >
            캔버스 열기 →
          </Link>
        </div>
      </div>

      {isRenaming && (
        <RenameArchitectureDialog
          currentName={architecture.name}
          isRenaming={renameArchitecture.isPending}
          errorMessage={renameArchitecture.error?.message ?? null}
          onCancel={() => setIsRenaming(false)}
          onConfirm={(name) => renameArchitecture.mutate({ id: architecture.id, name }, { onSuccess: () => setIsRenaming(false) })}
        />
      )}
    </div>
  );
}
