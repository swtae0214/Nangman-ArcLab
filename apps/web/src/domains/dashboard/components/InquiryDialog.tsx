"use client";

import { useEffect, useRef, useState } from "react";
import {
  INQUIRY_MAX_MESSAGE_LENGTH,
  InquiryTooManyRequestsError,
  submitInquiry,
  validateInquiryEmail,
  validateInquiryMessage,
  type InquiryType,
} from "@/lib/inquiry";

const TYPE_OPTIONS: { value: InquiryType; label: string }[] = [
  { value: "bug", label: "버그 신고" },
  { value: "idea", label: "기능 제안" },
  { value: "help", label: "사용 문의" },
  { value: "etc", label: "기타" },
];

const PLACEHOLDER_BY_TYPE: Record<InquiryType, string> = {
  bug: "어떤 설계(이름)의 어떤 화면에서 무엇을 했을 때 어떤 일이 일어났나요? 기대한 동작과, 관련된 규칙 ID(예: SPOF-001)가 있다면 함께 알려 주세요.",
  idea: "어떤 점이 불편한가요? 무엇이 있으면 좋을지 적어 주세요.",
  help: "궁금한 점을 적어 주세요. 설계 이름을 함께 알려 주면 더 정확히 답할 수 있어요.",
  etc: "하고 싶은 말을 편하게 적어 주세요.",
};

type SendStatus = "idle" | "sending" | "success" | "error";

function getSendButtonLabel(status: SendStatus): string {
  if (status === "sending") return "보내는 중…";
  if (status === "error") return "다시 보내기";
  return "보내기";
}

interface InquiryTypeChipsProps {
  type: InquiryType;
  disabled: boolean;
  onChange: (type: InquiryType) => void;
}

function InquiryTypeChips({ type, disabled, onChange }: Readonly<InquiryTypeChipsProps>) {
  return (
    <fieldset className="mb-5" disabled={disabled}>
      <legend className="mb-2 text-[14px] font-bold text-dash-fg-sub">어떤 내용인가요?</legend>
      <div className="flex flex-wrap gap-2">
        {TYPE_OPTIONS.map((option) => (
          <label
            key={option.value}
            className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] ${
              type === option.value
                ? "border-dash-accent bg-dash-accent-soft font-bold text-dash-accent"
                : "border-dash-line-strong text-dash-fg-sub hover:bg-dash-hover"
            }`}
          >
            <input
              type="radio"
              name="inquiry-type"
              value={option.value}
              checked={type === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface InquirySuccessScreenProps {
  hasEmail: boolean;
  onClose: () => void;
  closeButtonRef: React.RefObject<HTMLButtonElement | null>;
}

function InquirySuccessScreen({ hasEmail, onClose, closeButtonRef }: Readonly<InquirySuccessScreenProps>) {
  useEffect(() => {
    closeButtonRef.current?.focus();
  }, [closeButtonRef]);

  return (
    <div className="flex flex-col items-center py-4 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-dash-ok/20 text-[28px] text-dash-ok">✓</div>
      <h2 id="inquiry-dialog-title" className="mt-4 text-[18px] font-bold text-dash-fg">
        문의가 접수됐어요
      </h2>
      <p className="mt-2 text-[14px] leading-[1.6] text-dash-fg-sub">
        내용을 확인하는 대로 답변드릴게요.
        {hasEmail ? " 답장은 남겨 주신 이메일로 보내 드려요." : " 익명으로 접수되어 답장은 드릴 수 없어요."}
      </p>
      <button
        ref={closeButtonRef}
        type="button"
        onClick={onClose}
        className="mt-5 h-11 rounded-xl bg-dash-accent px-6 text-[15px] font-bold text-dash-on-accent hover:brightness-110"
      >
        닫기
      </button>
    </div>
  );
}

interface InquiryBottomRowProps {
  isCloseConfirmOpen: boolean;
  isDisabled: boolean;
  status: SendStatus;
  onContinueEditing: () => void;
  onConfirmClose: () => void;
  onCancel: () => void;
  onSubmit: () => void;
}

interface InquiryCloseConfirmRowProps {
  onContinueEditing: () => void;
  onConfirmClose: () => void;
}

function InquiryCloseConfirmRow({ onContinueEditing, onConfirmClose }: Readonly<InquiryCloseConfirmRowProps>) {
  const continueButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    continueButtonRef.current?.focus();
  }, []);

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[13px] font-semibold text-dash-fg-sub">닫으면 작성한 내용이 사라져요.</p>
      <div className="flex justify-end gap-2.5">
        <button
          ref={continueButtonRef}
          type="button"
          onClick={onContinueEditing}
          className="h-11 rounded-xl border border-dash-line-strong px-5 text-[15px] font-semibold text-dash-fg hover:bg-dash-hover"
        >
          계속 쓰기
        </button>
        <button
          type="button"
          onClick={onConfirmClose}
          className="h-11 rounded-xl bg-dash-sev-critical px-5 text-[15px] font-bold text-dash-on-accent hover:opacity-90"
        >
          닫기
        </button>
      </div>
    </div>
  );
}

function InquiryBottomRow({
  isCloseConfirmOpen,
  isDisabled,
  status,
  onContinueEditing,
  onConfirmClose,
  onCancel,
  onSubmit,
}: Readonly<InquiryBottomRowProps>) {
  if (isCloseConfirmOpen) {
    return <InquiryCloseConfirmRow onContinueEditing={onContinueEditing} onConfirmClose={onConfirmClose} />;
  }

  return (
    <div className="flex justify-end gap-2.5">
      <button
        type="button"
        disabled={isDisabled}
        onClick={onCancel}
        className="h-11 rounded-xl border border-dash-line-strong px-5 text-[15px] font-semibold text-dash-fg hover:bg-dash-hover disabled:opacity-60"
      >
        취소
      </button>
      <button
        type="button"
        disabled={isDisabled}
        onClick={onSubmit}
        className="h-11 rounded-xl bg-dash-accent px-5 text-[15px] font-bold text-dash-on-accent hover:brightness-110 disabled:opacity-60"
      >
        {getSendButtonLabel(status)}
      </button>
    </div>
  );
}

interface InquiryDialogProps {
  onClose: () => void;
}

/**
 * 헤더의 "문의" 버튼으로 여는 문의·피드백 모달 — docs/dashboard-redesign/PROMPT-inquiry.md 기준.
 * 서버 연동은 아직 안 정해져서 submitInquiry(lib/inquiry.ts)는 목(mock) 구현이다 — 실제 서버가
 * 정해지면 그 함수 내부만 바꾸면 되고, 이 컴포넌트는 그대로 둔다.
 */
export function InquiryDialog({ onClose }: Readonly<InquiryDialogProps>) {
  const [type, setType] = useState<InquiryType>("bug");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [messageError, setMessageError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [status, setStatus] = useState<SendStatus>("idle");
  const [failureMessage, setFailureMessage] = useState<string | null>(null);
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = useState(false);

  const messageRef = useRef<HTMLTextAreaElement | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messageRef.current?.focus();
  }, []);

  const hasUnsentContent = status !== "success" && message.trim().length > 0;

  const requestClose = () => {
    if (status === "sending") return;
    if (isCloseConfirmOpen) return;
    if (hasUnsentContent) {
      setIsCloseConfirmOpen(true);
      return;
    }
    onClose();
  };

  // Esc·배경 클릭 둘 다 "닫기 요청"으로 취급 — 보내는 중엔 무시하고, 닫기 확인 중이면 확인만 닫는다.
  const handleDismissRequest = () => {
    if (status === "sending") return;
    if (isCloseConfirmOpen) {
      setIsCloseConfirmOpen(false);
      return;
    }
    requestClose();
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      handleDismissRequest();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleDismissRequest는 매 렌더 새로 만들어져서 의존성에 넣으면 리스너가 계속 재등록된다. 최신 status/isCloseConfirmOpen/hasUnsentContent는 아래에 직접 나열해 반영한다.
  }, [status, isCloseConfirmOpen, hasUnsentContent]);

  // 배경(바깥) 클릭으로 닫기 — 배경 div 자체에 onClick을 달지 않고, Esc와 같은 방식(문서 레벨 리스너)으로
  // "다이얼로그 바깥을 눌렀는지"만 판단한다. 배경 div가 클릭 핸들러를 직접 갖지 않아도 되게 하기 위함이다.
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!dialogRef.current) return;
      if (dialogRef.current.contains(event.target as Node)) return;
      handleDismissRequest();
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 위 Esc 리스너와 같은 이유.
  }, [status, isCloseConfirmOpen, hasUnsentContent]);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const handleSubmit = async () => {
    const msgErr = validateInquiryMessage(message);
    const mailErr = validateInquiryEmail(email);
    setMessageError(msgErr);
    setEmailError(mailErr);
    if (msgErr) {
      messageRef.current?.focus();
      return;
    }
    if (mailErr) {
      emailRef.current?.focus();
      return;
    }

    setStatus("sending");
    setFailureMessage(null);
    try {
      await submitInquiry({ type, message: message.trim(), email: email.trim() || undefined });
      setStatus("success");
    } catch (error) {
      setStatus("error");
      setFailureMessage(
        error instanceof InquiryTooManyRequestsError
          ? "너무 자주 보냈어요. 잠시 후 다시 시도해 주세요."
          : "보내지 못했어요. 작성한 내용은 그대로 있어요. 잠시 후 다시 시도해 주세요.",
      );
    }
  };

  const isDisabled = status === "sending";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 max-[520px]:items-end max-[520px]:px-0">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="inquiry-dialog-title"
        className="max-h-[92vh] w-full max-w-[480px] overflow-y-auto rounded-2xl border border-dash-line-strong bg-dash-panel p-6 font-sans max-[520px]:max-w-none max-[520px]:rounded-b-none max-[520px]:rounded-t-[18px]"
      >
        {status === "success" ? (
          <InquirySuccessScreen hasEmail={email.trim().length > 0} onClose={onClose} closeButtonRef={closeButtonRef} />
        ) : (
          <>
            <div className="mb-5 flex items-center justify-between">
              <h2 id="inquiry-dialog-title" className="text-[18px] font-bold text-dash-fg">
                문의 · 피드백
              </h2>
              <button
                type="button"
                aria-label="닫기"
                disabled={isDisabled}
                onClick={requestClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[18px] text-dash-fg-mute hover:bg-dash-hover disabled:opacity-40"
              >
                ×
              </button>
            </div>

            <InquiryTypeChips type={type} disabled={isDisabled} onChange={setType} />

            <div className="mb-5">
              <label htmlFor="inquiry-message" className="mb-1.5 block text-[14px] font-bold text-dash-fg-sub">
                내용
              </label>
              <textarea
                id="inquiry-message"
                ref={messageRef}
                value={message}
                disabled={isDisabled}
                maxLength={INQUIRY_MAX_MESSAGE_LENGTH}
                placeholder={PLACEHOLDER_BY_TYPE[type]}
                onChange={(event) => {
                  setMessage(event.target.value);
                  if (messageError) setMessageError(null);
                }}
                aria-invalid={messageError != null}
                className={`min-h-[136px] w-full resize-y rounded-xl border bg-dash-bg px-3.5 py-3 text-[14px] text-dash-fg placeholder:text-dash-fg-mute focus:outline-none disabled:opacity-60 ${
                  messageError ? "border-dash-sev-critical" : "border-dash-line-strong focus:border-dash-accent"
                }`}
              />
              <div className="mt-1 flex items-center justify-between">
                {messageError ? (
                  <p role="alert" className="text-[12.5px] font-bold text-dash-sev-critical">
                    {messageError}
                  </p>
                ) : (
                  <span />
                )}
                <span className="font-jetbrains text-[12px] text-dash-fg-mute">
                  {message.length} / {INQUIRY_MAX_MESSAGE_LENGTH}
                </span>
              </div>
            </div>

            <div className="mb-5">
              <label htmlFor="inquiry-email" className="mb-1.5 block text-[14px] font-bold text-dash-fg-sub">
                답장 받을 이메일 (선택)
              </label>
              <input
                id="inquiry-email"
                ref={emailRef}
                type="email"
                value={email}
                disabled={isDisabled}
                placeholder="you@example.com"
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (emailError) setEmailError(null);
                }}
                aria-invalid={emailError != null}
                className={`w-full rounded-xl border bg-dash-bg px-3.5 py-3 text-[14px] text-dash-fg placeholder:text-dash-fg-mute focus:outline-none disabled:opacity-60 ${
                  emailError ? "border-dash-sev-critical" : "border-dash-line-strong focus:border-dash-accent"
                }`}
              />
              {emailError && (
                <p role="alert" className="mt-1 text-[12.5px] font-bold text-dash-sev-critical">
                  {emailError}
                </p>
              )}
              <p className="mt-2 text-[12.5px] text-dash-fg-sub">
                이메일을 남기시면 개인 메일로 회신드립니다. 비워두면 익명 문의로 접수됩니다.
              </p>
              <p className="mt-0.5 text-[12px] text-dash-fg-mute">
                이 페이지는 이름·전화번호를 수집하지 않습니다. 이메일은 회신 목적으로만 사용됩니다.
              </p>
            </div>

            {status === "error" && failureMessage && (
              <p role="alert" className="mb-3 rounded-xl border border-dash-sev-critical-border bg-dash-sev-critical-bg px-3.5 py-2.5 text-[13px] font-semibold text-dash-sev-critical">
                {failureMessage}
              </p>
            )}

            <InquiryBottomRow
              isCloseConfirmOpen={isCloseConfirmOpen}
              isDisabled={isDisabled}
              status={status}
              onContinueEditing={() => setIsCloseConfirmOpen(false)}
              onConfirmClose={onClose}
              onCancel={requestClose}
              onSubmit={() => void handleSubmit()}
            />
          </>
        )}
      </div>
    </div>
  );
}
