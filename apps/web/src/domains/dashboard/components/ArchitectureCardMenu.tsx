"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

interface ArchitectureCardMenuProps {
  href: string;
  onRename: () => void;
  onDuplicate: () => void;
  onCopyShareLink: () => void;
  onDeleteRequest: () => void;
}

/**
 * 카드/표 행의 "⋯" 메뉴 — 열기/이름 바꾸기/복제/공유 링크 복사/삭제를 한 곳에 모은다.
 * PROMPT_1.md 요구사항: Esc·바깥 클릭으로 닫힘, 스크롤·리사이즈 시 닫힘, 열리면 첫 항목에 포커스,
 * 닫히면 "⋯" 버튼으로 포커스 복귀, role="menu"/aria-haspopup/aria-expanded.
 */
export function ArchitectureCardMenu({ href, onRename, onDuplicate, onCopyShareLink, onDeleteRequest }: Readonly<ArchitectureCardMenuProps>) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const firstItemRef = useRef<HTMLAnchorElement | null>(null);
  const menuId = useId();

  const close = () => {
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!isOpen) return;
    firstItemRef.current?.focus();

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current?.contains(event.target as Node)) return;
      setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const handleScrollOrResize = () => setIsOpen(false);

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScrollOrResize, { passive: true, capture: true });
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScrollOrResize, { capture: true });
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [isOpen]);

  const runAndClose = (action: () => void) => {
    setIsOpen(false);
    action();
  };

  return (
    <div
      ref={containerRef}
      className="relative"
      // 카드/행 전체가 <Link>라서, 메뉴 버튼·항목 클릭이 그 링크 네비게이션으로 안 새게 막는다.
      onClick={(event) => event.preventDefault()}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-label="더보기"
        title="더보기"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        className="flex h-9 w-9 items-center justify-center rounded-lg text-dash-fg-sub hover:bg-dash-hover hover:text-dash-fg"
      >
        ⋯
      </button>
      {isOpen && (
        <div id={menuId} role="menu" className="absolute right-0 top-full z-20 mt-1 w-44 rounded-xl border border-dash-line-strong bg-dash-card py-1 font-sans text-[14px] shadow-lg">
          <Link
            ref={firstItemRef}
            href={href}
            role="menuitem"
            onClick={() => setIsOpen(false)}
            className="block w-full px-4 py-2.5 text-left text-dash-fg hover:bg-dash-hover"
          >
            열기
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => runAndClose(onRename)}
            className="block w-full px-4 py-2.5 text-left text-dash-fg hover:bg-dash-hover"
          >
            이름 바꾸기
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => runAndClose(onDuplicate)}
            className="block w-full px-4 py-2.5 text-left text-dash-fg hover:bg-dash-hover"
          >
            복제
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => runAndClose(onCopyShareLink)}
            className="block w-full px-4 py-2.5 text-left text-dash-fg hover:bg-dash-hover"
          >
            공유 링크 복사
          </button>
          <div className="my-1 h-px bg-dash-line" />
          <button
            type="button"
            role="menuitem"
            onClick={() => runAndClose(onDeleteRequest)}
            className="block w-full px-4 py-2.5 text-left text-dash-sev-critical hover:bg-dash-hover"
          >
            삭제
          </button>
        </div>
      )}
    </div>
  );
}
