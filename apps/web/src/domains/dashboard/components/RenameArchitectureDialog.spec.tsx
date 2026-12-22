import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RenameArchitectureDialog } from "./RenameArchitectureDialog";

describe("RenameArchitectureDialog", () => {
  it("현재 이름이 입력란에 미리 채워져 있다", () => {
    render(<RenameArchitectureDialog currentName="기존 이름" isRenaming={false} errorMessage={null} onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByLabelText("새 이름")).toHaveValue("기존 이름");
  });

  it("이름을 바꾸지 않으면 저장 버튼이 비활성화된다", () => {
    render(<RenameArchitectureDialog currentName="기존 이름" isRenaming={false} errorMessage={null} onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
  });

  it("이름을 바꾸고 제출하면 onConfirm이 trim된 이름으로 호출된다", () => {
    const onConfirm = vi.fn();
    render(<RenameArchitectureDialog currentName="기존 이름" isRenaming={false} errorMessage={null} onCancel={vi.fn()} onConfirm={onConfirm} />);
    fireEvent.change(screen.getByLabelText("새 이름"), { target: { value: "  새 이름  " } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(onConfirm).toHaveBeenCalledWith("새 이름");
  });

  it("저장하는 중이면 버튼 문구가 바뀐다", () => {
    render(<RenameArchitectureDialog currentName="기존 이름" isRenaming errorMessage={null} onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByText("저장하는 중...")).toBeInTheDocument();
  });

  it("에러 메시지를 보여준다", () => {
    render(
      <RenameArchitectureDialog currentName="기존 이름" isRenaming={false} errorMessage="이미 있는 이름이에요." onCancel={vi.fn()} onConfirm={vi.fn()} />,
    );
    expect(screen.getByText("이미 있는 이름이에요.")).toBeInTheDocument();
  });

  it("Esc를 누르면 onCancel이 호출된다", () => {
    const onCancel = vi.fn();
    render(<RenameArchitectureDialog currentName="기존 이름" isRenaming={false} errorMessage={null} onCancel={onCancel} onConfirm={vi.fn()} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
