import type { CurrentUser } from "@nangman/shared-types";
import Link from "next/link";
import { GITHUB_LOGIN_URL } from "@/lib/api";

const SIZE_CLASS = {
  md: "h-[46px] px-[22px] text-[15px]",
  sm: "h-[38px] px-4 text-sm",
} as const;

/** 로그인 여부에 따라 "캔버스 시작하기"(기존 세션) 또는 "GitHub로 시작하기"(로그인 화면 이동)로 바뀌는 CTA. */
export function StartCta({
  user,
  label = "빈 캔버스로 시작 →",
  loggedInLabel = "캔버스 시작하기 →",
  size = "md",
  className = "",
}: Readonly<{
  user: CurrentUser | null | undefined;
  label?: string;
  loggedInLabel?: string;
  size?: "md" | "sm";
  className?: string;
}>) {
  const sharedClassName = `inline-flex items-center gap-2 rounded-[var(--radius-bp-btn)] border border-bp-accent bg-bp-accent font-bold text-[#0A0A0A] transition-transform hover:-translate-y-px hover:shadow-[0_8px_28px_rgba(91,157,255,0.28)] ${SIZE_CLASS[size]} ${className}`;

  if (user) {
    return (
      <Link href="/architectures" className={sharedClassName}>
        {loggedInLabel}
      </Link>
    );
  }
  return (
    <a href={GITHUB_LOGIN_URL} className={sharedClassName}>
      {label}
    </a>
  );
}
