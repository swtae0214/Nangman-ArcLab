"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createArchitecture, listArchitectures, updateArchitecture } from "@/lib/api";

export const TUTORIAL_ARCHITECTURE_NAME = "Bluprif 튜토리얼";
const TUTORIAL_EMPTY_GRAPH = { nodes: [], edges: [] };

/**
 * 헤더의 "튜토리얼" 메뉴와 대시보드의 "샘플로 시작하기" 카드가 같은 로직을 쓴다 — 이미 만들어둔
 * "Bluprif 튜토리얼" 설계가 있으면 새로 안 만들고 그래프만 비운 뒤 다시 열고, 없으면 새로 만든다.
 */
export function useStartTutorial() {
  const router = useRouter();
  const [isStarting, setIsStarting] = useState(false);

  const start = async () => {
    setIsStarting(true);
    try {
      const architectures = await listArchitectures();
      const existing = architectures.find((architecture) => architecture.name === TUTORIAL_ARCHITECTURE_NAME);
      if (existing) {
        await updateArchitecture(existing.id, { graph: TUTORIAL_EMPTY_GRAPH });
        router.push(`/architectures/${existing.id}?tutorial=1`);
      } else {
        const created = await createArchitecture({ name: TUTORIAL_ARCHITECTURE_NAME, graph: TUTORIAL_EMPTY_GRAPH });
        router.push(`/architectures/${created.id}?tutorial=1`);
      }
    } finally {
      setIsStarting(false);
    }
  };

  return { start, isStarting };
}
