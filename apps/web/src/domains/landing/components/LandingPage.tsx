"use client";

import { useCurrentUser } from "@/lib/use-current-user";
import { AuthErrorBanner } from "./AuthErrorBanner";
import { EditorShowcase } from "./EditorShowcase";
import { FinalCta } from "./FinalCta";
import { Header } from "./Header";
import { Hero } from "./Hero";
import { NoticeSection } from "./NoticeSection";
import { RulesSection } from "./RulesSection";
import { Scrollytelling } from "./Scrollytelling";
import { VoyageBand } from "./VoyageBand";
import { useReducedMotion } from "../hooks/use-reduced-motion";

/** docs/home-redesign 리디자인 3단계까지(토큰·레이아웃·Header·Hero·스크롤리텔링·에디터 스크린샷·항해 배너·검증 규칙·계산 기준·최종 CTA). */
export function LandingPage() {
  const { data: user } = useCurrentUser();
  const reducedMotion = useReducedMotion();

  return (
    <div id="top" className="min-h-screen bg-bp-bg font-noto-kr text-bp-fg">
      <Header />
      <AuthErrorBanner />
      <main>
        <Hero user={user} reducedMotion={reducedMotion} />
        <Scrollytelling reducedMotion={reducedMotion} />
        <EditorShowcase reducedMotion={reducedMotion} />
        <VoyageBand reducedMotion={reducedMotion} />
        <RulesSection />
        <NoticeSection />
        <FinalCta user={user} />
      </main>
    </div>
  );
}
