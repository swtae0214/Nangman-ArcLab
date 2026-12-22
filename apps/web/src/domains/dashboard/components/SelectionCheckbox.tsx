"use client";

interface SelectionCheckboxProps {
  checked: boolean;
  /** 전체 선택 칸에서 "일부만 선택됨"을 나타낼 때만 true로 넘긴다. */
  mixed?: boolean;
  label: string;
  onChange: () => void;
}

/** 20px 둥근 사각형 체크박스 — 네이티브 input의 기본 모양이 대시보드 디자인과 안 어울려서,
 * 선택되면 accent 색으로 채우고 체크 아이콘을 그리는 커스텀 모양으로 대신한다. */
export function SelectionCheckbox({ checked, mixed = false, label, onChange }: Readonly<SelectionCheckboxProps>) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={mixed ? "mixed" : checked}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onChange();
      }}
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors ${
        checked || mixed
          ? "border-dash-accent bg-dash-accent text-dash-on-accent"
          : "border-dash-line-strong bg-transparent text-transparent hover:border-dash-accent"
      }`}
    >
      {mixed ? (
        <svg width="10" height="2" viewBox="0 0 10 2" fill="none" aria-hidden="true">
          <rect width="10" height="2" rx="1" fill="currentColor" />
        </svg>
      ) : (
        <svg width="12" height="10" viewBox="0 0 12 10" fill="none" aria-hidden="true">
          <path d="M1 5L4.5 8.5L11 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );
}
