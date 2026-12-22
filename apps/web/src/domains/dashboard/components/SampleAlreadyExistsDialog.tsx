"use client";

import { useEffect, useRef } from "react";
import { formatRelativeTimeKo } from "@/lib/format-relative-time";

interface SampleAlreadyExistsDialogProps {
  existingDesignName: string;
  existingDesignUpdatedAt: string;
  isCreatingNew: boolean;
  onOpenExisting: () => void;
  onCreateNew: () => void;
  onCancel: () => void;
}

/**
 * 같은 이름의 샘플 설계가 이미 있을 때(findDesignByExactName) "불러오기"를 누르면 바로 또
 * 만들지 않고 먼저 묻는다 — 이름을 안 바꿨다면 사용자가 그 설계를 잊고 또 누른 것일 수도 있어서다.
 * DeleteConfirmDialog와 같은 모달 스타일(배경 클릭/Esc로 닫기)을 따른다.
 */
export function SampleAlreadyExistsDialog({
  existingDesignName,
  existingDesignUpdatedAt,
  isCreatingNew,
  onOpenExisting,
  onCreateNew,
  onCancel,
}: Readonly<SampleAlreadyExistsDialogProps>) {
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  // 배경 클릭으로 닫기 — Esc와 같은 방식(문서 레벨 리스너)으로 처리해서 배경 div 자체는
  // 클릭 핸들러를 갖지 않는다.
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!dialogRef.current) return;
      if (dialogRef.current.contains(event.target as Node)) return;
      onCancel();
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sample-exists-title"
        className="w-full max-w-sm rounded-2xl border border-dash-line-strong bg-dash-card p-6 font-sans"
      >
        <div id="sample-exists-title" className="mb-2 text-[18px] font-bold text-dash-fg">
          이전에 만든 설계가 있어요
        </div>
        <p className="mb-5 text-[14px] leading-[1.7] text-dash-fg-sub">
          <b className="text-dash-fg">&ldquo;{existingDesignName}&rdquo;</b>를 {formatRelativeTimeKo(existingDesignUpdatedAt)} 수정했어요. 그 설계를
          열까요, 아니면 새로 만들까요?
        </p>
        <div className="flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            onClick={onOpenExisting}
            className="h-11 rounded-xl bg-dash-accent px-5 text-[15px] font-bold text-dash-on-accent hover:brightness-110"
          >
            그 설계 열기
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            disabled={isCreatingNew}
            className="h-11 rounded-xl border border-dash-line-strong px-5 text-[15px] font-semibold text-dash-fg hover:bg-dash-hover disabled:opacity-60"
          >
            {isCreatingNew ? "만드는 중..." : "새로 만들기"}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="h-11 rounded-xl border border-dash-line-strong px-5 text-[15px] font-semibold text-dash-fg hover:bg-dash-hover"
          >
            취소
          </button>
        </div>
      </div>
    </div>
  );
}
