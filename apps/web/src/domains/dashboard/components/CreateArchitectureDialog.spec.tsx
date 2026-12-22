import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CreateArchitectureDialog } from "./CreateArchitectureDialog";

describe("CreateArchitectureDialog", () => {
  it("이름을 비운 채로는 만들기 버튼이 비활성화된다", () => {
    render(<CreateArchitectureDialog isCreating={false} errorMessage={null} onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByRole("button", { name: "만들기" })).toBeDisabled();
  });

  it("이름을 입력하고 제출하면 onConfirm이 trim된 이름으로 호출된다", () => {
    const onConfirm = vi.fn();
    render(<CreateArchitectureDialog isCreating={false} errorMessage={null} onCancel={vi.fn()} onConfirm={onConfirm} />);
    fireEvent.change(screen.getByLabelText("설계 이름"), { target: { value: "  낭만인프라  " } });
    fireEvent.click(screen.getByRole("button", { name: "만들기" }));
    expect(onConfirm).toHaveBeenCalledWith("낭만인프라");
  });

  it("만드는 중이면 버튼 문구가 바뀌고 비활성화된다", () => {
    render(<CreateArchitectureDialog isCreating errorMessage={null} onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByRole("button", { name: "만드는 중..." })).toBeDisabled();
  });

  it("에러 메시지를 보여준다", () => {
    render(<CreateArchitectureDialog isCreating={false} errorMessage="이미 있는 이름이에요." onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByText("이미 있는 이름이에요.")).toBeInTheDocument();
  });

  it("취소를 누르면 onCancel이 호출된다", () => {
    const onCancel = vi.fn();
    render(<CreateArchitectureDialog isCreating={false} errorMessage={null} onCancel={onCancel} onConfirm={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("Esc를 누르면 onCancel이 호출된다", () => {
    const onCancel = vi.fn();
    render(<CreateArchitectureDialog isCreating={false} errorMessage={null} onCancel={onCancel} onConfirm={vi.fn()} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
