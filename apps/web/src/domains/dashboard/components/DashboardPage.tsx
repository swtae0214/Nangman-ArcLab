"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { ArchitectureDashboardSummary } from "@nangman/shared-types";
import { useComponentPresets } from "@/domains/architecture-canvas/hooks/useCapacityCalculator";
import { useArchitectures, useCreateArchitecture, useDeleteArchitecture } from "@/lib/use-architectures";
import { useCurrentUser } from "@/lib/use-current-user";
import { getDesignMonthlyCostUsd } from "../dashboard-cost";
import {
  countDesignSeverities,
  countDesignsByFilter,
  filterDesigns,
  getNextAvailableDesignName,
  sortDesigns,
  sortDesignsByCost,
  type DesignFilter,
  type DesignSort,
} from "../dashboard-filters";
import { useDesignsViewMode } from "../hooks/use-designs-view-mode";
import { SAMPLE_ARCHITECTURES } from "../sample-architectures";
import { CreateArchitectureDialog } from "./CreateArchitectureDialog";
import { DashboardHeader } from "./DashboardHeader";
import { DeleteConfirmDialog } from "./DeleteConfirmDialog";
import { DesignCard } from "./DesignCard";
import { DesignsToolbar } from "./DesignsToolbar";
import { DesignTable } from "./DesignTable";
import { EmptyStateCard } from "./EmptyStateCard";
import { SamplesSection } from "./SamplesSection";
import { SeverityChip } from "./SeverityChip";

const EMPTY_GRAPH = { nodes: [], edges: [] };

export function DashboardPage() {
  const router = useRouter();
  const { data: currentUser, isLoading: isLoadingUser } = useCurrentUser();
  const [searchKeyword, setSearchKeyword] = useState("");
  const [filter, setFilter] = useState<DesignFilter>("all");
  const [sort, setSort] = useState<DesignSort>("recent");
  const [view, setView] = useDesignsViewMode();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ArchitectureDashboardSummary | null>(null);
  const { data: architectures, isLoading, error } = useArchitectures({ enabled: currentUser != null });
  const { data: presets } = useComponentPresets();
  const createArchitecture = useCreateArchitecture();
  const deleteArchitecture = useDeleteArchitecture();

  // 깃헙 로그인이 필수인 화면이라, 로그인 안 된 게 확인되면 마케팅 홈으로 돌려보낸다.
  useEffect(() => {
    if (!isLoadingUser && currentUser === null) {
      router.replace("/");
    }
  }, [isLoadingUser, currentUser, router]);

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    deleteArchitecture.mutate(pendingDelete.id, { onSuccess: () => setPendingDelete(null) });
  };

  const handleCreate = (createdName: string) => {
    createArchitecture.mutate(
      { name: createdName, graph: EMPTY_GRAPH },
      {
        onSuccess: (created) => {
          setIsCreateDialogOpen(false);
          router.push(`/architectures/${created.id}`);
        },
      },
    );
  };

  const existingDesigns = useMemo(
    () => (architectures ?? []).map((architecture) => ({ id: architecture.id, name: architecture.name, updatedAt: architecture.updatedAt })),
    [architectures],
  );
  const existingNames = useMemo(() => existingDesigns.map((design) => design.name), [existingDesigns]);

  const handleLoadFirstSample = () => {
    const sample = SAMPLE_ARCHITECTURES[0]!;
    const name = getNextAvailableDesignName(sample.name, existingNames);
    createArchitecture.mutate(
      { name, graph: sample.graph, isSample: true },
      { onSuccess: (created) => router.push(`/architectures/${created.id}`) },
    );
  };

  const errorMessage = error?.message ?? deleteArchitecture.error?.message ?? null;
  const presetList = useMemo(() => presets ?? [], [presets]);

  const totalSeverity = useMemo(() => {
    let crit = 0;
    let warn = 0;
    let info = 0;
    for (const architecture of architectures ?? []) {
      const counts = countDesignSeverities(architecture);
      crit += counts.critCount;
      warn += counts.warnCount;
      info += counts.infoCount;
    }
    return { crit, warn, info };
  }, [architectures]);

  const filterCounts = useMemo(() => countDesignsByFilter(architectures ?? []), [architectures]);

  const visibleArchitectures = useMemo(() => {
    const filtered = filterDesigns(architectures ?? [], searchKeyword, filter);
    if (sort === "cost") {
      const costByArchitectureId = new Map(
        filtered.map((architecture) => [architecture.id, getDesignMonthlyCostUsd(architecture.graph, presetList) ?? 0]),
      );
      return sortDesignsByCost(filtered, costByArchitectureId);
    }
    return sortDesigns(filtered, sort);
  }, [architectures, searchKeyword, filter, sort, presetList]);

  // 로그인 확인 중이거나(깜빡임 방지) 로그인 안 돼서 곧 홈으로 리다이렉트될 거면, 대시보드 내용은 아직 안 그린다.
  if (isLoadingUser || !currentUser) {
    return <div className="flex min-h-screen items-center justify-center bg-dash-bg text-sm text-dash-fg-mute">불러오는 중...</div>;
  }

  const hasNoDesignsAtAll = !isLoading && (architectures ?? []).length === 0;

  return (
    <div className="min-h-screen bg-dash-bg font-sans text-dash-fg">
      <DashboardHeader />

      <div className="mx-auto max-w-[1248px] px-6 pb-20 pt-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <h1 className="m-0 text-[28px] font-extrabold tracking-[-0.4px] text-dash-fg">내 설계</h1>
            {!hasNoDesignsAtAll && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[15px] text-dash-fg-sub">
                <span>확인할 점 {totalSeverity.crit + totalSeverity.warn + totalSeverity.info}건</span>
                {totalSeverity.crit > 0 && <SeverityChip severity="CRITICAL" count={totalSeverity.crit} />}
                {totalSeverity.warn > 0 && <SeverityChip severity="WARNING" count={totalSeverity.warn} />}
                {totalSeverity.info > 0 && <SeverityChip severity="INFO" count={totalSeverity.info} />}
              </div>
            )}
          </div>
          <div className="flex gap-2.5">
            <input
              value={searchKeyword}
              onChange={(event) => setSearchKeyword(event.target.value)}
              placeholder="설계 검색..."
              className="h-11 w-56 rounded-xl border border-dash-line-strong bg-dash-card px-3.5 text-[14px] text-dash-fg placeholder:text-dash-fg-mute focus:border-dash-accent focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setIsCreateDialogOpen(true)}
              className="h-11 whitespace-nowrap rounded-xl bg-dash-accent px-5 text-[14px] font-bold text-dash-on-accent hover:brightness-110"
            >
              + 새 설계
            </button>
          </div>
        </div>

        {errorMessage && <p className="mt-4 text-sm text-dash-sev-critical">{errorMessage}</p>}

        {isLoading ? (
          <p className="mt-8 text-sm text-dash-fg-mute">불러오는 중...</p>
        ) : hasNoDesignsAtAll ? (
          <EmptyStateCard
            onStartBlank={() => setIsCreateDialogOpen(true)}
            onLoadSample={handleLoadFirstSample}
            isLoadingSample={createArchitecture.isPending}
            loadSampleErrorMessage={createArchitecture.error?.message ?? null}
          />
        ) : (
          <>
            <DesignsToolbar
              counts={filterCounts}
              filter={filter}
              onFilterChange={setFilter}
              view={view}
              onViewChange={setView}
              sort={sort}
              onSortChange={setSort}
            />

            {visibleArchitectures.length === 0 ? (
              <div className="mt-10 rounded-xl border border-dash-line bg-dash-card px-6 py-10 text-center">
                <p className="text-[15px] text-dash-fg-sub">조건에 맞는 설계가 없어요.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchKeyword("");
                    setFilter("all");
                  }}
                  className="mt-3 h-10 rounded-xl border border-dash-line-strong px-4 text-[14px] font-semibold text-dash-fg hover:bg-dash-hover"
                >
                  조건 지우기
                </button>
              </div>
            ) : view === "table" ? (
              <DesignTable architectures={visibleArchitectures} presets={presetList} onDeleteRequest={setPendingDelete} />
            ) : (
              <div className="mt-6 grid grid-cols-3 gap-5 max-[1100px]:grid-cols-2 max-[700px]:grid-cols-1">
                {visibleArchitectures.map((architecture) => (
                  <DesignCard key={architecture.id} architecture={architecture} presets={presetList} onDeleteRequest={setPendingDelete} />
                ))}
                <button
                  type="button"
                  onClick={() => setIsCreateDialogOpen(true)}
                  className="flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-[var(--radius-dash-card)] border border-dashed border-dash-line-strong text-dash-fg-sub hover:border-dash-accent hover:text-dash-accent"
                >
                  <span className="text-[28px]">+</span>
                  <span className="text-[14px] font-semibold">빈 캔버스에서 시작</span>
                </button>
              </div>
            )}

            <SamplesSection existingDesigns={existingDesigns} />
          </>
        )}
      </div>

      {pendingDelete && (
        <DeleteConfirmDialog
          architectureName={pendingDelete.name}
          isDeleting={deleteArchitecture.isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      )}

      {isCreateDialogOpen && (
        <CreateArchitectureDialog
          isCreating={createArchitecture.isPending}
          errorMessage={createArchitecture.error?.message ?? null}
          onCancel={() => setIsCreateDialogOpen(false)}
          onConfirm={handleCreate}
        />
      )}
    </div>
  );
}
