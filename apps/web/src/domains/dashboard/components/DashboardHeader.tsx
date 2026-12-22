"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { siteConfig } from "@/config/site";
import { createArchitecture, listArchitectures, updateArchitecture } from "@/lib/api";
import { useCurrentUser, useLogout } from "@/lib/use-current-user";
import { UserMenu } from "@/components/UserMenu";

const README_URL = `${siteConfig.githubUrl}/blob/main/README.md`;
const TUTORIAL_ARCHITECTURE_NAME = "Bluprif 튜토리얼";
const TUTORIAL_EMPTY_GRAPH = { nodes: [], edges: [] };

/**
 * docs/dashboard-redesign 목업의 헤더 — 로그인 후 화면(그동안 쓰던 초록색 ConsoleNavBar)을 랜딩과
 * 같은 Bluprif 로고/브랜드로 통일한다. 색 토큰(dash-*)은 랜딩(bp-*)과 값이 달라서 공용 Header와
 * 억지로 합치지 않고 별도 컴포넌트로 뒀다(판단 — 내일 리뷰 때 확인 필요).
 */
export function DashboardHeader() {
  const router = useRouter();
  const { data: user } = useCurrentUser();
  const logout = useLogout();
  const [isStartingTutorial, setIsStartingTutorial] = useState(false);

  const handleLogout = () => {
    logout.mutate(undefined, { onSuccess: () => router.push("/") });
  };

  // ConsoleNavBar에 있던 로직을 그대로 옮겼다 — 이미 만들어둔 "Bluprif 튜토리얼"이 있으면 새로
  // 안 만들고 그래프만 비운 뒤 다시 연다.
  const handleStartTutorial = async () => {
    setIsStartingTutorial(true);
    try {
      const architectures = await listArchitectures();
      const existing = architectures.find((architecture) => architecture.name === TUTORIAL_ARCHITECTURE_NAME);
      if (existing) {
        await updateArchitecture(existing.id, { graph: TUTORIAL_EMPTY_GRAPH });
        router.push(`/architectures/${existing.id}?tutorial=1`);
      } else {
        const created = await createArchitecture({ name: TUTORIAL_ARCHITECTURE_NAME, graph: TUTORIAL_EMPTY_GRAPH });
        router.push(`/architectures/${created.id}?tutorial=1`);
      }
    } finally {
      setIsStartingTutorial(false);
    }
  };

  return (
    <header className="sticky top-0 z-20 border-b border-dash-line bg-dash-bg/96 backdrop-blur-sm">
      <div className="mx-auto flex h-17 max-w-[1248px] items-center justify-between gap-4 px-6">
        <Link href="/architectures" className="flex items-center gap-2.5">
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
          <button
            type="button"
            onClick={() => void handleStartTutorial()}
            disabled={isStartingTutorial}
            className="flex h-17 items-center border-b-[3px] border-transparent text-[15px] font-medium text-dash-fg-sub hover:text-dash-fg disabled:opacity-50"
          >
            {isStartingTutorial ? "준비 중..." : "튜토리얼"}
          </button>
        </nav>

        {user ? <UserMenu user={user} onLogout={handleLogout} isLoggingOut={logout.isPending} /> : <div className="h-9 w-9" />}
      </div>
    </header>
  );
}
