import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ArchitectureCardMenu } from "./ArchitectureCardMenu";

function renderMenu(overrides: Record<string, unknown> = {}) {
  const props = {
    href: "/architectures/1",
    onRename: vi.fn(),
    onDuplicate: vi.fn(),
    onCopyShareLink: vi.fn(),
    onDeleteRequest: vi.fn(),
    ...overrides,
  };
  render(<ArchitectureCardMenu {...props} />);
  return props;
}

describe("ArchitectureCardMenu", () => {
  it("기본 상태에서는 메뉴가 닫혀 있다", () => {
    renderMenu();
    expect(screen.getByRole("button", { name: "더보기" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("더보기를 누르면 메뉴가 열린다", () => {
    renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "더보기" }));
    expect(screen.getByRole("button", { name: "더보기" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("이름 바꾸기를 누르면 onRename이 호출되고 메뉴가 닫힌다", () => {
    const onRename = vi.fn();
    renderMenu({ onRename });
    fireEvent.click(screen.getByRole("button", { name: "더보기" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "이름 바꾸기" }));
    expect(onRename).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("복제/공유 링크 복사/삭제도 각각 콜백을 호출한다", () => {
    const onDuplicate = vi.fn();
    const onCopyShareLink = vi.fn();
    const onDeleteRequest = vi.fn();
    renderMenu({ onDuplicate, onCopyShareLink, onDeleteRequest });

    fireEvent.click(screen.getByRole("button", { name: "더보기" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "복제" }));
    expect(onDuplicate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "더보기" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "공유 링크 복사" }));
    expect(onCopyShareLink).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "더보기" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "삭제" }));
    expect(onDeleteRequest).toHaveBeenCalledTimes(1);
  });

  it("Esc를 누르면 메뉴가 닫힌다", () => {
    renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "더보기" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("메뉴 바깥을 클릭하면 닫힌다", () => {
    renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "더보기" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
