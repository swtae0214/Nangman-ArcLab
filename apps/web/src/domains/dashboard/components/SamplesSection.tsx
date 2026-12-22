"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCreateArchitecture } from "@/lib/use-architectures";
import { findDesignByExactName, getNextAvailableDesignName } from "../dashboard-filters";
import { useStartTutorial } from "../hooks/use-start-tutorial";
import { SAMPLE_ARCHITECTURES } from "../sample-architectures";
import { SampleAlreadyExistsDialog } from "./SampleAlreadyExistsDialog";

export interface ExistingDesignSummary {
  id: string;
  name: string;
  updatedAt: string;
}

interface SamplesSectionProps {
  existingDesigns: readonly ExistingDesignSummary[];
}

/** docs/dashboard-redesign 목업의 "샘플로 시작하기" — 샘플을 누르면 그 그래프로 새 설계를 만들고 바로 연다. */
export function SamplesSection({ existingDesigns }: Readonly<SamplesSectionProps>) {
  const router = useRouter();
  const createArchitecture = useCreateArchitecture();
  const { start: handleStartTutorial, isStarting: isStartingTutorial } = useStartTutorial();
  const [pendingSample, setPendingSample] = useState<(typeof SAMPLE_ARCHITECTURES)[number] | null>(null);

  const createFromSample = (sample: (typeof SAMPLE_ARCHITECTURES)[number]) => {
    const existingNames = existingDesigns.map((design) => design.name);
    const name = getNextAvailableDesignName(sample.name, existingNames);
    createArchitecture.mutate(
      { name, graph: sample.graph, isSample: true },
      { onSuccess: (created) => router.push(`/architectures/${created.id}`) },
    );
  };

  const handleLoadSample = (sample: (typeof SAMPLE_ARCHITECTURES)[number]) => {
    const existingMatch = findDesignByExactName(sample.name, existingDesigns);
    if (existingMatch) {
      setPendingSample(sample);
      return;
    }
    createFromSample(sample);
  };

  const pendingExistingMatch = pendingSample ? findDesignByExactName(pendingSample.name, existingDesigns) : undefined;

  return (
    <section className="mt-12">
      <h2 className="m-0 text-[20px] font-bold text-dash-fg">샘플로 시작하기</h2>
      <div className="mt-3.5 grid grid-cols-3 gap-4 max-[900px]:grid-cols-1">
        <button
          type="button"
          disabled={isStartingTutorial}
          onClick={() => void handleStartTutorial()}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-dash-line bg-dash-card px-[18px] py-4 text-left hover:border-dash-accent hover:bg-dash-hover disabled:opacity-60"
        >
          <div>
            <b className="block text-[16px] text-dash-fg">튜토리얼</b>
            <span className="mt-1 block text-[14px] text-dash-fg-mute">캔버스 사용법을 단계별로 안내해드려요</span>
          </div>
          <span className="shrink-0 whitespace-nowrap text-[15px] font-bold text-dash-accent">
            {isStartingTutorial ? "준비 중..." : "시작하기 →"}
          </span>
        </button>
        {SAMPLE_ARCHITECTURES.map((sample) => (
          <button
            key={sample.name}
            type="button"
            disabled={createArchitecture.isPending}
            onClick={() => handleLoadSample(sample)}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-dash-line bg-dash-card px-[18px] py-4 text-left hover:border-dash-accent hover:bg-dash-hover disabled:opacity-60"
          >
            <div>
              <b className="block text-[16px] text-dash-fg">{sample.name.replace(/^샘플 /, "")}</b>
              <span className="mt-1 block text-[14px] text-dash-fg-mute">{sample.description}</span>
            </div>
            <span className="shrink-0 whitespace-nowrap text-[15px] font-bold text-dash-accent">불러오기 →</span>
          </button>
        ))}
      </div>
      {createArchitecture.isError && (
        <p className="mt-2 text-[13px] text-dash-sev-critical">샘플을 불러오지 못했어요. 잠시 후 다시 시도해주세요.</p>
      )}

      {pendingSample && pendingExistingMatch && (
        <SampleAlreadyExistsDialog
          existingDesignName={pendingExistingMatch.name}
          existingDesignUpdatedAt={pendingExistingMatch.updatedAt}
          isCreatingNew={createArchitecture.isPending}
          onCancel={() => setPendingSample(null)}
          onOpenExisting={() => router.push(`/architectures/${pendingExistingMatch.id}`)}
          onCreateNew={() => createFromSample(pendingSample)}
        />
      )}
    </section>
  );
}
