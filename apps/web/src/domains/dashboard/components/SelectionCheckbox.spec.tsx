import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SelectionCheckbox } from "./SelectionCheckbox";

describe("SelectionCheckbox", () => {
  it("선택 안 됐을 때 aria-checked가 false다", () => {
    render(<SelectionCheckbox checked={false} label="선택" onChange={() => {}} />);
    expect(screen.getByRole("checkbox", { name: "선택" })).toHaveAttribute("aria-checked", "false");
  });

  it("선택됐을 때 aria-checked가 true다", () => {
    render(<SelectionCheckbox checked label="선택" onChange={() => {}} />);
    expect(screen.getByRole("checkbox", { name: "선택" })).toHaveAttribute("aria-checked", "true");
  });

  it("mixed일 때 aria-checked가 mixed다", () => {
    render(<SelectionCheckbox checked={false} mixed label="전체 선택" onChange={() => {}} />);
    expect(screen.getByRole("checkbox", { name: "전체 선택" })).toHaveAttribute("aria-checked", "mixed");
  });

  it("클릭하면 onChange가 호출되고, 바깥 클릭 핸들러로는 전파되지 않는다", () => {
    const onChange = vi.fn();
    const onOuterClick = vi.fn();
    render(
      <div onClick={onOuterClick}>
        <SelectionCheckbox checked={false} label="선택" onChange={onChange} />
      </div>,
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "선택" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onOuterClick).not.toHaveBeenCalled();
  });
});
