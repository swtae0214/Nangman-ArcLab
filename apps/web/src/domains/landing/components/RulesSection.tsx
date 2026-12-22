"use client";

import type { RuleCategory, RuleSeverity, ValidationRuleCatalogItem } from "@nangman/shared-types";
import { useMemo, useState } from "react";
import { useValidationRuleCatalog } from "@/lib/use-catalog";
import { useReveal } from "../hooks/use-reveal";

const SEVERITY_ORDER: RuleSeverity[] = ["CRITICAL", "WARNING", "INFO"];
const SEVERITY_META: Record<RuleSeverity, { label: string; icon: string; colorClass: string }> = {
  CRITICAL: { label: "심각", icon: "◆", colorClass: "text-bp-sev-critical" },
  WARNING: { label: "경고", icon: "▲", colorClass: "text-bp-sev-warning" },
  INFO: { label: "정보", icon: "●", colorClass: "text-bp-sev-info" },
};
const CATEGORY_ORDER: RuleCategory[] = ["RELIABILITY", "SECURITY", "PERFORMANCE"];
const CATEGORY_LABEL: Record<RuleCategory, string> = {
  RELIABILITY: "가용성",
  SECURITY: "보안",
  PERFORMANCE: "성능·확장",
};

const SEVERITY_BORDER_CLASS: Record<RuleSeverity, string> = {
  CRITICAL: "border-l-bp-sev-critical",
  WARNING: "border-l-bp-sev-warning",
  INFO: "border-l-bp-sev-info",
};
// outline은 border와 달리 레이아웃 박스 크기에 영향을 주지 않아서, hover 때 두께를 늘려도 안쪽 글자가
// 다시 배치되지 않는다(border-width를 바꾸면 content box가 줄어들어 텍스트 줄바꿈이 틀어졌다). offset을
// 0으로 둬서 테두리 바로 바깥에 딱 붙게 하고, border-color는 그대로 둬서 선이 두 겹으로 보이지 않게 한다.
const SEVERITY_HOVER_OUTLINE_CLASS: Record<RuleSeverity, string> = {
  CRITICAL: "hover:outline-bp-sev-critical/30",
  WARNING: "hover:outline-bp-sev-warning/30",
  INFO: "hover:outline-bp-sev-info/30",
};

type SeverityFilter = "ALL" | RuleSeverity;
type CategoryFilter = "ALL" | RuleCategory;

function RuleCard({ rule, index }: Readonly<{ rule: ValidationRuleCatalogItem; index: number }>) {
  const [open, setOpen] = useState(false);
  const { ref, inView } = useReveal<HTMLButtonElement>();
  const contentId = `rule-desc-${rule.code}`;

  return (
    <button
      ref={ref}
      type="button"
      aria-expanded={open}
      aria-controls={contentId}
      onClick={() => setOpen((v) => !v)}
      style={{ transitionDelay: `${(index % 3) * 0.08}s` }}
      className={`bp-reveal rounded-[10px] border border-bp-line border-l-[3px] bg-bp-card p-[18px] pb-4 text-left transition-colors hover:outline hover:outline-2 hover:outline-offset-0 ${SEVERITY_BORDER_CLASS[rule.severity]} ${SEVERITY_HOVER_OUTLINE_CLASS[rule.severity]} ${inView ? "bp-in" : ""}`}
    >
      <span className="rounded-[5px] border border-bp-line-strong px-[7px] py-[1px] font-jetbrains text-[11px] text-bp-fg-sub">
        {CATEGORY_LABEL[rule.category]}
      </span>
      <h5 className="m-0 mt-3 text-[15px] leading-[1.45] text-bp-fg">{rule.name}</h5>
      <p id={contentId} className={`m-0 mt-2 text-[13px] leading-[1.65] text-bp-fg-sub ${open ? "" : "line-clamp-2"}`}>
        {rule.description}
      </p>
      <code className="mt-3 block font-jetbrains text-[11px] text-bp-fg-mute">{rule.code}</code>
    </button>
  );
}

export function RulesSection() {
  const { data: rules } = useValidationRuleCatalog();
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [query, setQuery] = useState("");
  const { ref: eyebrowRef, inView: eyebrowInView } = useReveal<HTMLDivElement>();
  const { ref: headingRef, inView: headingInView } = useReveal<HTMLHeadingElement>();
  const { ref: leadRef, inView: leadInView } = useReveal<HTMLParagraphElement>();
  const { ref: filtersRef, inView: filtersInView } = useReveal<HTMLDivElement>();

  const list = useMemo(() => rules ?? [], [rules]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: list.length, CRITICAL: 0, WARNING: 0, INFO: 0, RELIABILITY: 0, SECURITY: 0, PERFORMANCE: 0 };
    for (const rule of list) {
      c[rule.severity] += 1;
      c[rule.category] += 1;
    }
    return c;
  }, [list]);

  const normalizedQuery = query.trim().toLowerCase();
  const groups = SEVERITY_ORDER.map((severity) => {
    const filtered = list.filter(
      (rule) =>
        rule.severity === severity &&
        (severityFilter === "ALL" || severityFilter === severity) &&
        (categoryFilter === "ALL" || categoryFilter === rule.category) &&
        (!normalizedQuery || `${rule.name}${rule.code}${rule.description}`.toLowerCase().includes(normalizedQuery)),
    );
    return { severity, filtered };
  });
  const totalShown = groups.reduce((sum, group) => sum + group.filtered.length, 0);

  return (
    <section id="rules" className="py-28 max-[980px]:py-20">
      <div className="mx-auto max-w-(--container-bp) px-10 max-[980px]:px-[22px]">
        <div ref={eyebrowRef} className={`bp-reveal font-jetbrains text-[13px] text-bp-accent ${eyebrowInView ? "bp-in" : ""}`}>
          ## static validation
        </div>
        <h2
          ref={headingRef}
          className={`bp-reveal m-0 text-[34px] font-bold tracking-[-0.8px] text-bp-fg max-[980px]:text-[22px] ${headingInView ? "bp-in" : ""}`}
        >
          검증 규칙 14가지
        </h2>
        <p ref={leadRef} className={`bp-reveal mt-3.5 max-w-[640px] text-base text-bp-fg-sub ${leadInView ? "bp-in" : ""}`}>
          구성만 보고 확인할 수 있는 약점을 규칙으로 점검해요. 카드를 누르면 이유가 펼쳐져요.
        </p>

        <div
          ref={filtersRef}
          className={`bp-reveal mt-8 flex flex-wrap items-center gap-2.5 rounded-xl border border-bp-line bg-bp-card p-3 ${filtersInView ? "bp-in" : ""}`}
        >
          <button
            type="button"
            aria-pressed={severityFilter === "ALL"}
            onClick={() => setSeverityFilter("ALL")}
            className={`h-[34px] rounded-full border px-3.5 text-[13px] ${severityFilter === "ALL" ? "border-bp-accent bg-bp-accent-soft text-bp-fg" : "border-bp-line-strong text-bp-fg-sub"}`}
          >
            전체<span className="ml-1.5 font-jetbrains text-bp-fg-mute">{counts.ALL}</span>
          </button>
          {SEVERITY_ORDER.map((severity) => (
            <button
              key={severity}
              type="button"
              aria-pressed={severityFilter === severity}
              onClick={() => setSeverityFilter(severity)}
              className={`h-[34px] rounded-full border px-3.5 text-[13px] ${severityFilter === severity ? "border-bp-accent bg-bp-accent-soft text-bp-fg" : "border-bp-line-strong text-bp-fg-sub"}`}
            >
              {SEVERITY_META[severity].icon} {SEVERITY_META[severity].label}
              <span className="ml-1.5 font-jetbrains text-bp-fg-mute">{counts[severity]}</span>
            </button>
          ))}
          <span className="mx-1 h-[22px] w-px bg-bp-line" aria-hidden />
          {CATEGORY_ORDER.map((category) => (
            <button
              key={category}
              type="button"
              aria-pressed={categoryFilter === category}
              onClick={() => setCategoryFilter((current) => (current === category ? "ALL" : category))}
              className={`h-[34px] rounded-full border px-3.5 text-[13px] ${categoryFilter === category ? "border-bp-accent bg-bp-accent-soft text-bp-fg" : "border-bp-line-strong text-bp-fg-sub"}`}
            >
              {CATEGORY_LABEL[category]}
              <span className="ml-1.5 font-jetbrains text-bp-fg-mute">{counts[category]}</span>
            </button>
          ))}
          <label className="ml-auto flex items-center max-[980px]:ml-0 max-[980px]:w-full">
            <span className="sr-only">규칙 검색</span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="규칙 검색"
              className="h-[34px] w-[200px] rounded-lg border border-bp-line-strong bg-bp-bg px-3 text-[13px] text-bp-fg max-[980px]:w-full"
            />
          </label>
        </div>

        {totalShown === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-bp-line p-10 text-center text-bp-fg-mute">
            조건에 맞는 규칙이 없어요.
          </div>
        ) : (
          groups.map(
            ({ severity, filtered }) =>
              filtered.length > 0 && (
                <div key={severity} className="mt-9">
                  <h4 className="m-0 mb-3.5 flex items-center gap-2.5 text-sm font-bold">
                    <b className={SEVERITY_META[severity].colorClass}>
                      {SEVERITY_META[severity].icon} {SEVERITY_META[severity].label}
                    </b>
                    <span className="text-[13px] font-normal text-bp-fg-mute">{filtered.length}개</span>
                  </h4>
                  <div className="grid grid-cols-3 gap-3.5 max-[980px]:grid-cols-1">
                    {filtered.map((rule, index) => (
                      <RuleCard key={rule.code} rule={rule} index={index} />
                    ))}
                  </div>
                </div>
              ),
          )
        )}
      </div>
    </section>
  );
}
