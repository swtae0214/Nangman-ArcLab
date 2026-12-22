"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

interface RenameArchitectureDialogProps {
  currentName: string;
  isRenaming: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onConfirm: (name: string) => void;
}

/** CreateArchitectureDialog와 같은 모달 스타일(배경 클릭/Esc로 닫기)을 그대로 따른다. */
export function RenameArchitectureDialog({ currentName, isRenaming, errorMessage, onCancel, onConfirm }: RenameArchitectureDialogProps) {
  const [name, setName] = useState(currentName);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed === "" || trimmed === currentName) return;
    onConfirm(trimmed);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4" onClick={onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-architecture-title"
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-dash-line-strong bg-dash-card p-6 font-sans"
      >
        <div id="rename-architecture-title" className="mb-4 text-[18px] font-bold text-dash-fg">
          이름 바꾸기
        </div>
        <label className="sr-only" htmlFor="rename-architecture-name">
          새 이름
        </label>
        <input
          id="rename-architecture-name"
          ref={nameInputRef}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={40}
          className="mb-1.5 w-full rounded-xl border border-dash-line-strong bg-dash-bg px-3.5 py-3 text-[15px] text-dash-fg placeholder:text-dash-fg-mute focus:border-dash-accent focus:outline-none"
        />
        {errorMessage && <p className="mb-2 text-[12.5px] text-dash-sev-critical">{errorMessage}</p>}
        <div className="mt-4 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="h-11 rounded-xl border border-dash-line-strong px-5 text-[15px] font-semibold text-dash-fg hover:bg-dash-hover"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={isRenaming || name.trim() === "" || name.trim() === currentName}
            className="h-11 rounded-xl bg-dash-accent px-5 text-[15px] font-bold text-dash-on-accent hover:brightness-110 disabled:opacity-60"
          >
            {isRenaming ? "저장하는 중..." : "저장"}
          </button>
        </div>
      </form>
    </div>
  );
}
