import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SampleAlreadyExistsDialog } from "./SampleAlreadyExistsDialog";

describe("SampleAlreadyExistsDialog", () => {
  it("기존 설계 이름을 보여준다", () => {
    render(
      <SampleAlreadyExistsDialog
        existingDesignName="샘플 3-Tier 웹 서비스"
        existingDesignUpdatedAt="2026-01-01T00:00:00.000Z"
        isCreatingNew={false}
        onOpenExisting={vi.fn()}
        onCreateNew={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByText(/샘플 3-Tier 웹 서비스/)).toBeInTheDocument();
  });

  it("'그 설계 열기'를 누르면 onOpenExisting이 호출된다", () => {
    const onOpenExisting = vi.fn();
    render(
      <SampleAlreadyExistsDialog
        existingDesignName="샘플"
        existingDesignUpdatedAt="2026-01-01T00:00:00.000Z"
        isCreatingNew={false}
        onOpenExisting={onOpenExisting}
        onCreateNew={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "그 설계 열기" }));
    expect(onOpenExisting).toHaveBeenCalledTimes(1);
  });

  it("'새로 만들기'를 누르면 onCreateNew가 호출되고, 만드는 중이면 비활성화된다", () => {
    const onCreateNew = vi.fn();
    const { rerender } = render(
      <SampleAlreadyExistsDialog
        existingDesignName="샘플"
        existingDesignUpdatedAt="2026-01-01T00:00:00.000Z"
        isCreatingNew={false}
        onOpenExisting={vi.fn()}
        onCreateNew={onCreateNew}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "새로 만들기" }));
    expect(onCreateNew).toHaveBeenCalledTimes(1);

    rerender(
      <SampleAlreadyExistsDialog
        existingDesignName="샘플"
        existingDesignUpdatedAt="2026-01-01T00:00:00.000Z"
        isCreatingNew
        onOpenExisting={vi.fn()}
        onCreateNew={onCreateNew}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "만드는 중..." })).toBeDisabled();
  });

  it("취소를 누르면 onCancel이 호출된다", () => {
    const onCancel = vi.fn();
    render(
      <SampleAlreadyExistsDialog
        existingDesignName="샘플"
        existingDesignUpdatedAt="2026-01-01T00:00:00.000Z"
        isCreatingNew={false}
        onOpenExisting={vi.fn()}
        onCreateNew={vi.fn()}
        onCancel={onCancel}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("Esc를 누르면 onCancel이 호출된다", () => {
    const onCancel = vi.fn();
    render(
      <SampleAlreadyExistsDialog
        existingDesignName="샘플"
        existingDesignUpdatedAt="2026-01-01T00:00:00.000Z"
        isCreatingNew={false}
        onOpenExisting={vi.fn()}
        onCreateNew={vi.fn()}
        onCancel={onCancel}
      />,
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("다이얼로그 바깥을 클릭하면 onCancel이 호출된다", () => {
    const onCancel = vi.fn();
    render(
      <SampleAlreadyExistsDialog
        existingDesignName="샘플"
        existingDesignUpdatedAt="2026-01-01T00:00:00.000Z"
        isCreatingNew={false}
        onOpenExisting={vi.fn()}
        onCreateNew={vi.fn()}
        onCancel={onCancel}
      />,
    );
    fireEvent.mouseDown(document.body);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("다이얼로그 안쪽을 클릭하면 onCancel이 호출되지 않는다", () => {
    const onCancel = vi.fn();
    render(
      <SampleAlreadyExistsDialog
        existingDesignName="샘플"
        existingDesignUpdatedAt="2026-01-01T00:00:00.000Z"
        isCreatingNew={false}
        onOpenExisting={vi.fn()}
        onCreateNew={vi.fn()}
        onCancel={onCancel}
      />,
    );
    fireEvent.mouseDown(screen.getByRole("alertdialog"));
    expect(onCancel).not.toHaveBeenCalled();
  });
});
