import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EmptyStateCard } from "./EmptyStateCard";

describe("EmptyStateCard", () => {
  it("안내 문구와 3단계 설명을 보여준다", () => {
    render(<EmptyStateCard onStartBlank={vi.fn()} onLoadSample={vi.fn()} isLoadingSample={false} />);
    expect(screen.getByText("첫 설계를 만들어 볼까요?")).toBeInTheDocument();
    expect(screen.getByText("그리기")).toBeInTheDocument();
    expect(screen.getByText("확인하기")).toBeInTheDocument();
    expect(screen.getByText("고치기")).toBeInTheDocument();
  });

  it("'빈 캔버스로 시작'의 시작하기를 누르면 onStartBlank가 호출된다", () => {
    const onStartBlank = vi.fn();
    render(<EmptyStateCard onStartBlank={onStartBlank} onLoadSample={vi.fn()} isLoadingSample={false} />);
    fireEvent.click(screen.getByRole("button", { name: "시작하기" }));
    expect(onStartBlank).toHaveBeenCalledTimes(1);
  });

  it("샘플 불러오기를 누르면 onLoadSample(0)이 호출된다", () => {
    const onLoadSample = vi.fn();
    render(<EmptyStateCard onStartBlank={vi.fn()} onLoadSample={onLoadSample} isLoadingSample={false} />);
    fireEvent.click(screen.getByRole("button", { name: "샘플 불러오기" }));
    expect(onLoadSample).toHaveBeenCalledWith(0);
  });

  it("샘플을 불러오는 중이면 버튼이 비활성화된다", () => {
    render(<EmptyStateCard onStartBlank={vi.fn()} onLoadSample={vi.fn()} isLoadingSample />);
    expect(screen.getByRole("button", { name: "샘플 불러오기" })).toBeDisabled();
  });

  it("샘플 불러오기 에러 메시지를 보여준다", () => {
    render(<EmptyStateCard onStartBlank={vi.fn()} onLoadSample={vi.fn()} isLoadingSample={false} loadSampleErrorMessage="문제가 발생했어요." />);
    expect(screen.getByText("문제가 발생했어요.")).toBeInTheDocument();
  });
});
