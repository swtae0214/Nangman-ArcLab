import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DeleteConfirmDialog } from "./DeleteConfirmDialog";

describe("DeleteConfirmDialog", () => {
  it("기본 제목과 메시지를 보여준다", () => {
    render(<DeleteConfirmDialog message="정말 삭제할까요?" isDeleting={false} onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByText("설계를 삭제할까요?")).toBeInTheDocument();
    expect(screen.getByText("정말 삭제할까요?")).toBeInTheDocument();
  });

  it("title을 넘기면 그걸로 덮어쓴다", () => {
    render(<DeleteConfirmDialog title="3개의 설계를 삭제할까요?" message="메시지" isDeleting={false} onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByText("3개의 설계를 삭제할까요?")).toBeInTheDocument();
  });

  it("삭제 중이면 버튼 문구가 바뀌고 비활성화된다", () => {
    render(<DeleteConfirmDialog message="메시지" isDeleting onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByRole("button", { name: "삭제 중..." })).toBeDisabled();
  });

  it("취소를 누르면 onCancel이 호출된다", () => {
    const onCancel = vi.fn();
    render(<DeleteConfirmDialog message="메시지" isDeleting={false} onCancel={onCancel} onConfirm={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("삭제를 누르면 onConfirm이 호출된다", () => {
    const onConfirm = vi.fn();
    render(<DeleteConfirmDialog message="메시지" isDeleting={false} onCancel={vi.fn()} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole("button", { name: "삭제" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("Esc를 누르면 onCancel이 호출된다", () => {
    const onCancel = vi.fn();
    render(<DeleteConfirmDialog message="메시지" isDeleting={false} onCancel={onCancel} onConfirm={vi.fn()} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
