import type { CurrentUser } from "@nangman/shared-types";
import { StartCta } from "./StartCta";

export function FinalCta({ user }: Readonly<{ user: CurrentUser | null | undefined }>) {
  return (
    <section className="pb-[120px] pt-0">
      <div className="mx-auto max-w-(--container-bp) px-10 max-[980px]:px-[22px]">
        <div className="flex items-center justify-between gap-6 rounded-2xl border border-bp-line-strong bg-[linear-gradient(120deg,rgba(91,157,255,0.12),transparent_55%)] bg-bp-card p-11 max-[980px]:flex-col max-[980px]:items-start">
          <div>
            <h2 className="m-0 text-[28px] font-bold text-bp-fg">내 설계도 점검해 볼까요?</h2>
            <p className="m-0 mt-2 text-bp-fg-sub">지금 바로 캔버스를 열어서 직접 그려보세요.</p>
          </div>
          <StartCta user={user} />
        </div>
      </div>
    </section>
  );
}
