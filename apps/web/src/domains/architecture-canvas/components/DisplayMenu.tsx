"use client";

import { useEffect, useRef, useState } from "react";

interface DisplayMenuProps {
  showTrafficFlow: boolean;
  onToggleTrafficFlow: () => void;
  /** 17단계: "트래픽"이 켜져 있는 동안, 한 바퀴 재생이 끝나면 자동으로 다시 재생할지(이전 이름: 자동 반복). */
  showTrafficFlowAutoRepeat?: boolean;
  onToggleTrafficFlowAutoRepeat?: () => void;
  /** 17단계: "선 위에 숫자 표시" — "트래픽"의 하위 옵션이라, "트래픽"이 꺼져 있으면 체크박스 자체는
   *  보이되 비활성화된다. */
  showTrafficRps: boolean;
  onToggleTrafficRps: () => void;
  showNodeCost: boolean;
  onToggleNodeCost: () => void;
}

/**
 * 17단계: 시안 검토 피드백 — "트래픽 흐름 보기"/"트래픽(RPS) 표시"가 별개 토글로 나뉘어 있어서
 * 헷갈리고, 꺼진 하위 옵션(자동 반복)은 안 보이다가 켜야만 나타나서 "뭐가 있는지" 미리 알 수
 * 없었다는 지적 — 하나의 "트래픽" 토글 아래 체크박스 2개(선 위에 숫자 표시/반복 재생)로 모으고,
 * 꺼져 있어도 흐리게 보여줘서 어떤 옵션이 있는지 항상 알 수 있게 했다. 켜짐 색도 초록(이 앱에서는
 * "검증 통과"의 의미로 이미 쓰고 있다)과 안 겹치도록 인디고로 바꿨다.
 */
export function DisplayMenu({
  showTrafficFlow,
  onToggleTrafficFlow,
  showTrafficFlowAutoRepeat = false,
  onToggleTrafficFlowAutoRepeat,
  showTrafficRps,
  onToggleTrafficRps,
  showNodeCost,
  onToggleNodeCost,
}: DisplayMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const anyOn = showTrafficFlow || showNodeCost;

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current?.contains(event.target as Node)) return;
      setIsOpen(false);
    };
    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen]);

  return (
    <div ref={containerRef} className="absolute left-3 top-3 z-20">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs shadow-sm hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-3.5 w-3.5"
          aria-hidden
        >
          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        보기 옵션
        {anyOn && <span className="h-1.5 w-1.5 rounded-full bg-blue-500" aria-hidden />}
      </button>
      {isOpen && (
        <div className="mt-1 w-80 rounded-md border border-gray-200 bg-white p-1.5 shadow-lg dark:border-gray-700 dark:bg-gray-800">
          <MenuToggleRow
            label="트래픽"
            description="경로를 선 굵기로, 요청량을 노드 아래 숫자로 보여줘요"
            checked={showTrafficFlow}
            onToggle={onToggleTrafficFlow}
            title="사용자 요청이 로드밸런서·서버를 거쳐 DB까지 이동하는 구간을, 순서대로 한 번 훑고 멈추는 점으로 보여줘요"
          />
          <div className="mb-1 flex flex-col gap-0.5 pl-6">
            <MenuCheckbox
              label="노드 아래에 트래픽(RPS) 표시"
              checked={showTrafficRps}
              disabled={!showTrafficFlow}
              onToggle={onToggleTrafficRps}
              title="사용자(USER) 노드의 평균 RPS가 분배·호출선을 타고 각 노드까지 흘러간 값을 그 노드 아래에 보여줘요"
            />
            <MenuCheckbox
              label="반복 재생"
              checked={showTrafficFlowAutoRepeat}
              disabled={!showTrafficFlow || !onToggleTrafficFlowAutoRepeat}
              onToggle={onToggleTrafficFlowAutoRepeat ?? (() => {})}
              title="꺼져 있으면 한 번만 흐르고 멈춰요. 켜면 한 바퀴 끝날 때마다 다시 흘러요"
            />
            {!showTrafficFlow && <p className="px-1 text-[10px] text-gray-400 dark:text-gray-500">트래픽을 켜면 쓸 수 있어요.</p>}
          </div>
          <div className="my-1 border-t border-gray-100 dark:border-gray-700" />
          <MenuToggleRow
            label="비용"
            description="각 노드 아래에 월 비용을 보여줘요"
            checked={showNodeCost}
            onToggle={onToggleNodeCost}
            title="프리셋에 가격 데이터가 있는 노드 아래에 월 예상 비용을 보여줘요"
          />
        </div>
      )}
    </div>
  );
}

interface MenuToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  title?: string;
}

/** "트래픽"/"비용"처럼 큰 분류 단위의 토글 한 줄 — 이름/설명과 스위치를 한 행에 두고, 켜짐 색은 인디고로 통일한다. */
function MenuToggleRow({ label, description, checked, onToggle, title }: MenuToggleRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      title={title}
      className="flex w-full flex-col gap-0.5 rounded px-2 py-1.5 text-left hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 dark:hover:bg-gray-700"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-gray-700 dark:text-gray-200">{label}</span>
        <span className="relative shrink-0 rounded-full transition-colors" style={{ width: 36, height: 20, backgroundColor: checked ? "#4f46e5" : "#d1d5db" }}>
          <span
            className="absolute rounded-full bg-white transition-transform"
            style={{ width: 16, height: 16, top: 2, left: 2, transform: checked ? "translateX(16px)" : "translateX(0)" }}
          />
        </span>
      </span>
      <span className="text-[10px] text-gray-400 dark:text-gray-500">{description}</span>
    </button>
  );
}

interface MenuCheckboxProps {
  label: string;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
  title?: string;
}

/** "트래픽" 아래 하위 옵션 2개(선 위에 숫자 표시/반복 재생) — 상위가 꺼지면 숨기지 않고 흐리게만 둬서,
 *  어떤 옵션이 있는지는 항상 보이게 한다. */
function MenuCheckbox({ label, checked, disabled, onToggle, title }: MenuCheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      title={title}
      className={`flex items-center gap-1.5 rounded px-1 py-1 text-left text-[11px] focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
        disabled ? "cursor-not-allowed text-gray-300 dark:text-gray-600" : "text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-700"
      }`}
    >
      <span
        className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border"
        style={{
          borderColor: disabled ? "#d1d5db" : checked ? "#4f46e5" : "#9ca3af",
          backgroundColor: checked && !disabled ? "#4f46e5" : "transparent",
        }}
      >
        {checked && <span className="text-[9px] leading-none text-white">✓</span>}
      </span>
      {label}
    </button>
  );
}
