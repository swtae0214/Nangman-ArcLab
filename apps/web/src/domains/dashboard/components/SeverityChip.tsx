import type { RuleSeverity } from "@nangman/shared-types";
import { SEVERITY_LABEL } from "@/lib/severity-colors";

interface SeverityChipProps {
  severity: RuleSeverity;
  count: number;
}

const TONE_CLASS: Record<RuleSeverity, string> = {
  CRITICAL: "text-dash-sev-critical bg-dash-sev-critical-bg border-dash-sev-critical-border",
  WARNING: "text-dash-sev-warning bg-dash-sev-warning-bg border-dash-sev-warning-border",
  INFO: "text-dash-sev-info bg-dash-sev-info-bg border-dash-sev-info-border",
};

/** 색만으로 구분하지 않도록 "심각"/"경고"/"정보" 글자를 항상 같이 보여주는 칩 — severity-colors.ts의
 * SEVERITY_LABEL을 그대로 써서, 랜딩/에디터의 심각도 표기와 같은 말을 쓴다. */
export function SeverityChip({ severity, count }: Readonly<SeverityChipProps>) {
  return (
    <span className={`inline-flex h-7 items-center whitespace-nowrap rounded-lg border px-2.5 text-[13px] font-bold ${TONE_CLASS[severity]}`}>
      {SEVERITY_LABEL[severity]} {count}
    </span>
  );
}
