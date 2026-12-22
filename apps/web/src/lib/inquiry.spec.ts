import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InquirySubmitError, InquiryTooManyRequestsError, submitInquiry, validateInquiryEmail, validateInquiryMessage } from "./inquiry";

describe("validateInquiryMessage", () => {
  it("빈 내용은 거부한다", () => {
    expect(validateInquiryMessage("")).toBe("내용을 적어 주세요.");
  });

  it("공백만 있는 내용도 비어있는 것으로 본다", () => {
    expect(validateInquiryMessage("   ")).toBe("내용을 적어 주세요.");
  });

  it("9자 이하는 10자 이상 안내를 보여준다", () => {
    expect(validateInquiryMessage("123456789")).toBe("10자 이상 적어 주세요.");
  });

  it("10자 이상이면 통과한다", () => {
    expect(validateInquiryMessage("1234567890")).toBeNull();
  });
});

describe("submitInquiry", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    window.history.replaceState({}, "", "/");
  });

  it("쿼리가 없으면 1초 뒤 성공한다", async () => {
    const promise = submitInquiry({ type: "bug", message: "충분히 긴 문의 내용입니다" });
    await vi.advanceTimersByTimeAsync(1000);
    await expect(promise).resolves.toBeUndefined();
  });

  it("?inquiryMock=429 이면 InquiryTooManyRequestsError를 던진다", async () => {
    window.history.replaceState({}, "", "/?inquiryMock=429");
    const promise = submitInquiry({ type: "bug", message: "충분히 긴 문의 내용입니다" });
    const assertion = expect(promise).rejects.toBeInstanceOf(InquiryTooManyRequestsError);
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
  });

  it("?inquiryMock=fail 이면 InquirySubmitError를 던진다", async () => {
    window.history.replaceState({}, "", "/?inquiryMock=fail");
    const promise = submitInquiry({ type: "bug", message: "충분히 긴 문의 내용입니다" });
    const assertion = expect(promise).rejects.toBeInstanceOf(InquirySubmitError);
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
  });
});

describe("validateInquiryEmail", () => {
  it("빈 값은 선택 입력이라 통과한다", () => {
    expect(validateInquiryEmail("")).toBeNull();
  });

  it("형식이 올바른 이메일은 통과한다", () => {
    expect(validateInquiryEmail("user@example.com")).toBeNull();
  });

  it("@ 이 없으면 거부한다", () => {
    expect(validateInquiryEmail("user-example.com")).toBe("이메일 형식이 맞지 않아요.");
  });

  it("도메인에 점이 없으면 거부한다", () => {
    expect(validateInquiryEmail("user@example")).toBe("이메일 형식이 맞지 않아요.");
  });
});
