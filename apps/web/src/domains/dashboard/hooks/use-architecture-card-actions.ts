"use client";

import { useState } from "react";
import type { ArchitectureDashboardSummary } from "@nangman/shared-types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { shareArchitecture } from "@/lib/api";
import { useDuplicateArchitecture, useRenameArchitecture } from "@/lib/use-architectures";

/**
 * DesignTable의 행과 DesignDetailPanel이 똑같이 쓰던 "⋯" 메뉴 동작(이름 바꾸기 다이얼로그 상태,
 * 복제, 공유 링크 복사)을 하나로 합쳤다 — 중복 코드가 SonarQube 중복률 기준(3% 이하)을 넘겨서
 * 떨어진 걸 해결하기 위해서다(2026-12-22).
 */
export function useArchitectureCardActions(architecture: ArchitectureDashboardSummary) {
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

  return {
    href,
    isRenaming,
    setIsRenaming,
    renameArchitecture,
    duplicateArchitecture,
    handleCopyShareLink,
  };
}
