import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InquiryDialog } from "./InquiryDialog";
import { InquirySubmitError, submitInquiry } from "@/lib/inquiry";

vi.mock("@/lib/inquiry", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/inquiry")>();
  return { ...actual, submitInquiry: vi.fn() };
});

const mockedSubmitInquiry = vi.mocked(submitInquiry);

describe("InquiryDialog", () => {
  beforeEach(() => {
    mockedSubmitInquiry.mockReset();
  });

  it("열리면 내용 textarea에 포커스된다", () => {
    render(<InquiryDialog onClose={() => {}} />);
    expect(screen.getByLabelText("내용")).toHaveFocus();
  });

  it("유형을 바꾸면 안내 문구(placeholder)가 바뀐다", () => {
    render(<InquiryDialog onClose={() => {}} />);
    const textarea = screen.getByLabelText("내용") as HTMLTextAreaElement;
    expect(textarea.placeholder).toContain("SPOF-001");
    fireEvent.click(screen.getByRole("radio", { name: "기능 제안" }));
    expect(textarea.placeholder).toBe("어떤 점이 불편한가요? 무엇이 있으면 좋을지 적어 주세요.");
  });

  it("내용 없이 보내면 에러를 보여주고 textarea에 포커스한다", () => {
    render(<InquiryDialog onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "보내기" }));
    expect(screen.getByText("내용을 적어 주세요.")).toBeInTheDocument();
    expect(screen.getByLabelText("내용")).toHaveFocus();
  });

  it("10자 미만이면 길이 안내를 보여준다", () => {
    render(<InquiryDialog onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("내용"), { target: { value: "짧은내용" } });
    fireEvent.click(screen.getByRole("button", { name: "보내기" }));
    expect(screen.getByText("10자 이상 적어 주세요.")).toBeInTheDocument();
  });

  it("이메일 형식이 틀리면 에러를 보여준다", () => {
    render(<InquiryDialog onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("내용"), { target: { value: "충분히 긴 문의 내용입니다" } });
    fireEvent.change(screen.getByLabelText("답장 받을 이메일 (선택)"), { target: { value: "not-an-email" } });
    fireEvent.click(screen.getByRole("button", { name: "보내기" }));
    expect(screen.getByText("이메일 형식이 맞지 않아요.")).toBeInTheDocument();
  });

  it("이메일 없이 제출하면 익명 접수 문구를 보여준다", async () => {
    mockedSubmitInquiry.mockResolvedValue(undefined);
    render(<InquiryDialog onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("내용"), { target: { value: "충분히 긴 문의 내용입니다" } });
    fireEvent.click(screen.getByRole("button", { name: "보내기" }));
    await waitFor(() => expect(screen.getByText("문의가 접수됐어요")).toBeInTheDocument());
    expect(screen.getByText(/익명으로 접수되어/)).toBeInTheDocument();
  });

  it("이메일을 남기고 제출하면 회신 안내 문구를 보여준다", async () => {
    mockedSubmitInquiry.mockResolvedValue(undefined);
    render(<InquiryDialog onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("내용"), { target: { value: "충분히 긴 문의 내용입니다" } });
    fireEvent.change(screen.getByLabelText("답장 받을 이메일 (선택)"), { target: { value: "user@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "보내기" }));
    await waitFor(() => expect(screen.getByText(/답장은 남겨 주신 이메일로/)).toBeInTheDocument());
  });

  it("전송 실패하면 에러 배너와 '다시 보내기' 버튼을 보여준다", async () => {
    mockedSubmitInquiry.mockRejectedValue(new InquirySubmitError("실패"));
    render(<InquiryDialog onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("내용"), { target: { value: "충분히 긴 문의 내용입니다" } });
    fireEvent.click(screen.getByRole("button", { name: "보내기" }));
    await waitFor(() => expect(screen.getByText(/보내지 못했어요/)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "다시 보내기" })).toBeInTheDocument();
  });

  it("내용을 적은 뒤 닫으려 하면 확인 줄이 뜨고, '계속 쓰기'를 누르면 닫히지 않는다", () => {
    const onClose = vi.fn();
    render(<InquiryDialog onClose={onClose} />);
    fireEvent.change(screen.getByLabelText("내용"), { target: { value: "충분히 긴 문의 내용입니다" } });
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(screen.getByText("닫으면 작성한 내용이 사라져요.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "계속 쓰기" }));
    expect(screen.queryByText("닫으면 작성한 내용이 사라져요.")).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("내용이 없으면 바로 닫힌다", () => {
    const onClose = vi.fn();
    render(<InquiryDialog onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("닫기 확인 줄에서 '닫기'를 누르면 onClose가 호출된다", () => {
    const onClose = vi.fn();
    render(<InquiryDialog onClose={onClose} />);
    fireEvent.change(screen.getByLabelText("내용"), { target: { value: "충분히 긴 문의 내용입니다" } });
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    const closeButtons = screen.getAllByRole("button", { name: "닫기" });
    fireEvent.click(closeButtons[closeButtons.length - 1]!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("다이얼로그 바깥을 클릭하면 내용이 없을 때 바로 닫힌다", () => {
    const onClose = vi.fn();
    render(<InquiryDialog onClose={onClose} />);
    fireEvent.mouseDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("다이얼로그 안쪽을 클릭하면 닫히지 않는다", () => {
    const onClose = vi.fn();
    render(<InquiryDialog onClose={onClose} />);
    fireEvent.mouseDown(screen.getByRole("dialog"));
    expect(onClose).not.toHaveBeenCalled();
  });
});
