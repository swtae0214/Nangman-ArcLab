"use client";

import { useEffect } from "react";

interface DeleteConfirmDialogProps {
  architectureName: string;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** 삭제는 되돌릴 수 없는 작업이라, 카드의 "삭제" 버튼은 바로 지우지 않고 이 확인창을 먼저 띄운다. */
export function DeleteConfirmDialog({ architectureName, isDeleting, onCancel, onConfirm }: DeleteConfirmDialogProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-confirm-title"
        className="w-full max-w-sm rounded-2xl border border-dash-line-strong bg-dash-card p-6 font-sans"
        onClick={(event) => event.stopPropagation()}
      >
        <div id="delete-confirm-title" className="mb-2 text-[18px] font-bold text-dash-fg">
          설계를 삭제할까요?
        </div>
        <p className="mb-5 text-[14px] leading-[1.7] text-dash-fg-sub">
          <b className="text-dash-fg">&ldquo;{architectureName}&rdquo;</b> 설계를 삭제하면 되돌릴 수 없어요.
        </p>
        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="h-11 rounded-xl border border-dash-line-strong px-5 text-[15px] font-semibold text-dash-fg hover:bg-dash-hover"
          >
            취소
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="h-11 rounded-xl bg-[#FF8A8A] px-5 text-[15px] font-bold text-[#2A0808] hover:opacity-90 disabled:opacity-60"
          >
            {isDeleting ? "삭제 중..." : "삭제"}
          </button>
        </div>
      </div>
    </div>
  );
}
