export type InquiryType = "bug" | "idea" | "help" | "etc";

export interface InquiryInput {
  type: InquiryType;
  message: string;
  email?: string;
}

export const INQUIRY_MIN_MESSAGE_LENGTH = 10;
export const INQUIRY_MAX_MESSAGE_LENGTH = 2000;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/** 공백만 있으면 비어있는 것으로 본다 — 버튼 줄만 눌러도 통과하는 걸 막는다. */
export function validateInquiryMessage(message: string): string | null {
  const trimmed = message.trim();
  if (trimmed.length === 0) return "내용을 적어 주세요.";
  if (trimmed.length < INQUIRY_MIN_MESSAGE_LENGTH) return "10자 이상 적어 주세요.";
  return null;
}

/** 이메일은 선택 입력이라, 빈 값은 통과(검증 대상이 아님)로 본다. */
export function validateInquiryEmail(email: string): string | null {
  const trimmed = email.trim();
  if (trimmed.length === 0) return null;
  if (!EMAIL_PATTERN.test(trimmed)) return "이메일 형식이 맞지 않아요.";
  return null;
}

/** "너무 자주 보냈어요" 문구를 구분해서 보여주기 위해 에러 종류를 나눈다. */
export class InquiryTooManyRequestsError extends Error {}
export class InquirySubmitError extends Error {}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 서버 연동 결정 전까지 쓰는 목(mock) 구현 — 1초 지연 후 성공한다. `?inquiryMock=fail` /
 * `?inquiryMock=429` 쿼리로 실패를 흉내낼 수 있어서, 서버 없이도 실패 화면을 눈으로 확인할 수 있다.
 * 서버 방식이 정해지면 이 함수 내부만 실제 API 호출로 바꾸면 된다(호출하는 쪽은 그대로).
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- 서버 연동 전까지는 안 쓰지만, 실제 구현에서 받을 입력 모양을 시그니처로 고정해 둔다.
export async function submitInquiry(input: InquiryInput): Promise<void> {
  await delay(1000);

  const mock = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("inquiryMock") : null;
  if (mock === "429") throw new InquiryTooManyRequestsError("너무 자주 보냈어요.");
  if (mock === "fail") throw new InquirySubmitError("문의 전송에 실패했어요.");
}
