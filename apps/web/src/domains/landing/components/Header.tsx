"use client";

import Image from "next/image";
import { siteConfig } from "@/config/site";
import { useCurrentUser } from "@/lib/use-current-user";
import { useScrollProgress } from "../hooks/use-scroll-progress";
import { StartCta } from "./StartCta";

function GithubIcon() {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.2.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 016 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.3c0 .4.2.7.8.6A11.5 11.5 0 0023.5 12C23.5 5.7 18.3.5 12 .5z" />
    </svg>
  );
}

const NAV_LINKS = [
  { href: "#how", label: "사용 방법" },
  { href: "#rules", label: "검증 규칙" },
  { href: "#notice", label: "계산 기준" },
];

export function Header() {
  const { percent, scrolled } = useScrollProgress();
  const { data: user } = useCurrentUser();

  return (
    <>
      <div
        className="fixed left-0 top-0 z-[60] h-0.5 bg-bp-accent transition-[width] duration-150"
        style={{ width: `${percent}%` }}
        aria-hidden
      />
      <header
        className={`sticky top-0 z-50 transition-colors duration-200 ${
          scrolled ? "border-b border-bp-line bg-bp-bg/80 backdrop-blur-md" : "border-b border-transparent bg-transparent"
        }`}
      >
        <div className="mx-auto flex h-[68px] max-w-(--container-bp) items-center justify-between px-10 max-[980px]:px-[22px]">
          <a href="#top" className="flex items-center gap-2.5">
            <Image src="/home-redesign/logo-mark.svg" alt="" width={34} height={34} className="shrink-0" />
            <span className="flex flex-col gap-0.5 leading-[1.1]">
              <b className="text-[21px] font-bold tracking-[-0.2px] text-bp-fg max-[980px]:text-[17px]">{siteConfig.name}</b>
              <span className="whitespace-nowrap text-[11.5px] text-[#8A8A8A] max-[980px]:text-[10px]">
                by <em className="font-semibold not-italic text-[#E5E5E5]">{siteConfig.author}</em>{" "}
                <span className="text-[#9A9A9A]">·</span> <span className="font-bold text-bp-team">{siteConfig.team}</span>
              </span>
            </span>
          </a>

          <nav className="flex items-center gap-[30px] text-sm text-bp-fg-sub max-[980px]:gap-3.5">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} className="hover:text-bp-fg max-[980px]:hidden">
                {link.label}
              </a>
            ))}
            <a
              href={siteConfig.githubUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub"
              className="text-bp-fg-sub hover:text-bp-fg max-[980px]:hidden"
            >
              <GithubIcon />
            </a>
            <StartCta user={user} size="sm" label="시작하기" loggedInLabel="시작하기" />
          </nav>
        </div>
      </header>
    </>
  );
}
