"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { siteConfig } from "@/config/site";
import { useCurrentUser, useLogout } from "@/lib/use-current-user";
import { UserMenu } from "@/components/UserMenu";
import { InquiryDialog } from "./InquiryDialog";

const README_URL = `${siteConfig.githubUrl}/blob/main/README.md`;

/**
 * docs/dashboard-redesign 목업의 헤더 — 로그인 후 화면(그동안 쓰던 초록색 ConsoleNavBar)을 랜딩과
 * 같은 Bluprif 로고/브랜드로 통일한다. 색 토큰(dash-*)은 랜딩(bp-*)과 값이 달라서 공용 Header와
 * 억지로 합치지 않고 별도 컴포넌트로 뒀다(판단 — 내일 리뷰 때 확인 필요).
 */
export function DashboardHeader() {
  const router = useRouter();
  const { data: user } = useCurrentUser();
  const logout = useLogout();
  const [isInquiryOpen, setIsInquiryOpen] = useState(false);
  const inquiryButtonRef = useRef<HTMLButtonElement | null>(null);

  const handleLogout = () => {
    logout.mutate(undefined, { onSuccess: () => router.push("/") });
  };

  const handleCloseInquiry = () => {
    setIsInquiryOpen(false);
    inquiryButtonRef.current?.focus();
  };

  return (
    <header className="sticky top-0 z-20 border-b border-dash-line bg-dash-bg/96 backdrop-blur-sm">
      <div className="mx-auto flex h-17 max-w-[1248px] items-center justify-between gap-4 px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <Image src="/home-redesign/logo-mark.svg" alt="" width={34} height={34} className="shrink-0" />
          <span className="flex flex-col gap-0.5 leading-[1.1]">
            <b className="text-[22px] font-bold tracking-[-0.2px] text-dash-fg">{siteConfig.name}</b>
            <span className="whitespace-nowrap text-[12.5px] text-dash-fg-mute">
              by <b className="font-semibold text-dash-fg">{siteConfig.author}</b> <span>·</span>{" "}
              <span className="font-bold text-dash-team">{siteConfig.team}</span>
            </span>
          </span>
        </Link>

        <nav className="flex h-17 gap-[30px] max-[760px]:hidden">
          <Link
            href="/architectures"
            className="flex h-17 items-center border-b-[3px] border-dash-accent text-[15px] font-bold text-dash-fg"
          >
            내 설계
          </Link>
          <a
            href={README_URL}
            target="_blank"
            rel="noreferrer"
            className="flex h-17 items-center border-b-[3px] border-transparent text-[15px] font-medium text-dash-fg-sub hover:text-dash-fg"
          >
            문서
          </a>
        </nav>

        <div className="flex items-center gap-3">
          <button
            ref={inquiryButtonRef}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={isInquiryOpen}
            onClick={() => setIsInquiryOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-dash-line-strong px-3 text-[13px] font-semibold text-dash-fg-sub hover:bg-dash-hover"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M2 3.5C2 2.67 2.67 2 3.5 2h9c.83 0 1.5.67 1.5 1.5v6c0 .83-.67 1.5-1.5 1.5H6l-2.5 2.5V11H3.5C2.67 11 2 10.33 2 9.5v-6z"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </svg>
            문의
          </button>
          {user ? <UserMenu user={user} onLogout={handleLogout} isLoggingOut={logout.isPending} /> : <div className="h-9 w-9" />}
        </div>
      </div>

      {isInquiryOpen && <InquiryDialog onClose={handleCloseInquiry} />}
    </header>
  );
}
