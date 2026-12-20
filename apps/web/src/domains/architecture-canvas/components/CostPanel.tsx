"use client";

import { useId, useState, type ReactNode } from "react";
import { COMPONENT_META } from "../component-meta";
import { formatMonthlyCostUsd, type ArchitectureCostSummary, type NodeCostLine } from "../node-cost";

function formatPricingDate(iso?: string): string {
  if (!iso) return "미상";
  const date = new Date(iso);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

type CellKind = "resolved" | "needs-preset" | "needs-input";

function cellKind(line: NodeCostLine): CellKind {
  if (line.monthlyCostUsd !== undefined) return "resolved";
  if (line.unresolvedReason === "needs-preset") return "needs-preset";
  return "needs-input";
}

/** 0단계: costFree 라인은 "계산 대상"이 아니라 분모/막대/그룹 전부에서 뺀다. */
function isEligibleLine(line: NodeCostLine): boolean {
  return !line.costFree;
}

/** 8칸(실제로는 lines.length칸) 막대 — 채움/점선 테두리/빗금 세 가지 "모양"으로 상태를 구분한다(색만으로 구분 금지). */
function CostBarCell({ line }: { line: NodeCostLine }) {
  const kind = cellKind(line);
  const title = `${line.label} · ${
    kind === "resolved" ? "반영됨" : kind === "needs-preset" ? "프리셋 필요" : "가격 데이터 준비 중"
  }`;

  if (kind === "resolved") {
    return <div title={title} className="h-2 flex-1 rounded-sm bg-[#364FC7] dark:bg-[#8FA3FF]" />;
  }
  if (kind === "needs-preset") {
    return <div title={title} className="h-2 flex-1 rounded-sm border border-dashed border-gray-400 dark:border-gray-500" />;
  }
  return (
    <div
      title={title}
      className="h-2 flex-1 rounded-sm border border-gray-300 dark:border-gray-500 [--hatch-color:#d1d5db] dark:[--hatch-color:#364153]"
      style={{
        backgroundImage: "repeating-linear-gradient(45deg, var(--hatch-color, #d1d5db) 0, var(--hatch-color, #d1d5db) 1.5px, transparent 1.5px, transparent 4px)",
      }}
    />
  );
}

function InfoDotIcon() {
  return (
    <svg viewBox="0 0 16 16" width={12} height={12} className="mt-0.5 shrink-0" fill="currentColor" aria-hidden="true">
      <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="8" cy="5.1" r="1.1" />
      <rect x="7.1" y="7.2" width="1.8" height="5" rx="0.9" />
    </svg>
  );
}

/**
 * M2 디자인 개선: 하한값/가정을 알리는 핵심 문구(partialNote·excludedItemsNote)는 아무리 길어도
 * 잘리면 안 된다 — 전에는 타입 라벨과 같은 truncate 줄에 같이 들어 있어서 중간에 잘렸다. 이제는
 * 독립된 블록으로 떼어내 아이콘 + 줄바꿈 가능한 문구로 보여준다(색만으로 구분하지 않음).
 */
function CostBadge({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 rounded bg-amber-50 px-1.5 py-1 text-[11px] leading-4 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
      <InfoDotIcon />
      <span className="break-keep [overflow-wrap:anywhere]">{children}</span>
    </p>
  );
}

function CostGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200">{title}</p>
      <ul className="flex flex-col gap-1.5">{children}</ul>
    </div>
  );
}

/**
 * costFree 라인은 거의 다 같은 이유 문구를 공유해서(IAM/VPC/서브넷 등), 그걸 한 줄씩 다 풀어 쓰면
 * "줄글"이 되어 한눈에 안 들어온다. 이유 문구별로 한 번만 설명을 보여주고, 그 아래 해당 노드들을
 * 아이콘+이름 칩으로 나열해서 "어떤 리소스가 무료인지"를 스캔하기 쉽게 한다.
 */
function CostFreeGroup({ lines }: { lines: NodeCostLine[] }) {
  const linesByNote = new Map<string, NodeCostLine[]>();
  for (const line of lines) {
    const note = line.costFreeNote ?? "";
    const group = linesByNote.get(note) ?? [];
    group.push(line);
    linesByNote.set(note, group);
  }

  return (
    <details className="rounded-lg border border-gray-200 p-2 text-xs dark:border-gray-700">
      <summary className="cursor-pointer font-medium text-gray-600 dark:text-gray-300">
        원래 요금이 없는 항목 · {lines.length}
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        {Array.from(linesByNote.entries()).map(([note, group]) => (
          <div key={note}>
            <p className="mb-1 text-[11px] text-gray-400 dark:text-gray-500">{note}</p>
            <div className="flex flex-wrap gap-1.5">
              {group.map((line) => {
                const Icon = COMPONENT_META[line.type].Icon;
                return (
                  <span
                    key={line.nodeId}
                    title={`${line.label} · ${COMPONENT_META[line.type].label}`}
                    className="flex max-w-[140px] items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
                  >
                    <Icon size={12} />
                    <span className="truncate">{line.label}</span>
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}

/** M3: partialNote/excludedItemsNote 문구를 "행동 필요"/"한계·가정"/"무료 제공량" 세 종류로 가른다 — 문구 자체는 바꾸지 않는다. */
type NoteKind = "action" | "limit" | "free-tier";

/**
 * partialNote는 " · "로 사실을 이어 붙인 문구다(예: "트래픽 연결 없음: 처리량 0 · 프리티어(...) 반영됨").
 * 각 조각을 앞머리/포함된 단어로 분류한다 — "트래픽 연결 없음"으로 시작하면 사용자가 트래픽을 연결하면
 * 값이 바뀌는 "행동 필요"고, "프리티어"/"무료 제공량"이 들어 있으면 "무료 제공량", 나머지(LCU 미반영,
 * Provisioned Concurrency 안내 등)는 "한계·가정"이다.
 */
function classifyPartialSegment(segment: string): NoteKind {
  if (segment.startsWith("트래픽 연결 없음")) return "action";
  if (segment.includes("프리티어") || segment.includes("무료 제공량")) return "free-tier";
  return "limit";
}

function splitPartialNote(note: string): { kind: NoteKind; text: string }[] {
  return note
    .split(" · ")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)
    .map((text) => ({ kind: classifyPartialSegment(text), text }));
}

/** excludedItemsNote는 전부 "한계·가정" 분류다 — "(가정)"으로 끝나는 조각만 "가정", 나머지는 "미반영"이다. */
function splitLimitationNote(note: string): { assumptions: string[]; limitations: string[] } {
  const segments = note
    .split(" · ")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
  return {
    assumptions: segments.filter((segment) => segment.includes("(가정)")),
    limitations: segments.filter((segment) => !segment.includes("(가정)")),
  };
}

/**
 * M3: 같은 서비스 타입 + 같은 사양(프리셋, 또는 Fargate/App Runner처럼 사양을 직접 고르는 타입은
 * vCPU·메모리 단가 조합)인 라인을 한 행으로 묶기 위한 키. 사양 정보가 없는 사용량 기반 타입(NAT,
 * WAF, Lambda 등)은 타입만으로 묶는다 — "인스턴스 사양"이라는 개념 자체가 없어서다.
 */
function componentSpecSignature(line: NodeCostLine): string {
  if (!line.components) return line.nodeId;
  return line.components.map((component) => `${component.label}:${component.unitCostUsd.toFixed(8)}`).join(",");
}

function lineGroupKey(line: NodeCostLine): string {
  if (line.presetDisplayName) return `${line.type}::preset::${line.presetDisplayName}`;
  if (line.type === "FARGATE" || line.type === "APP_RUNNER") {
    return `${line.type}::spec::${componentSpecSignature(line)}`;
  }
  return `${line.type}::no-spec`;
}

interface CostLineGroup {
  key: string;
  members: NodeCostLine[];
  totalMonthlyCostUsd: number;
  hasActionNote: boolean;
}

function buildCostLineGroups(lines: NodeCostLine[]): CostLineGroup[] {
  const byKey = new Map<string, NodeCostLine[]>();
  for (const line of lines) {
    const key = lineGroupKey(line);
    const members = byKey.get(key) ?? [];
    members.push(line);
    byKey.set(key, members);
  }
  return Array.from(byKey.entries()).map(([key, members]) => ({
    key,
    members,
    totalMonthlyCostUsd: members.reduce((sum, member) => sum + (member.monthlyCostUsd ?? 0), 0),
    hasActionNote: members.some(
      (member) => member.partialNote !== undefined && splitPartialNote(member.partialNote).some((segment) => segment.kind === "action"),
    ),
  }));
}

/** 행동 필요 메모가 있는 묶음을 맨 위로, 그 안·나머지 각각은 비용이 큰 순으로 정렬한다. */
function sortCostLineGroups(groups: CostLineGroup[]): CostLineGroup[] {
  const byCostDesc = (a: CostLineGroup, b: CostLineGroup) => b.totalMonthlyCostUsd - a.totalMonthlyCostUsd;
  const actionGroups = groups.filter((group) => group.hasActionNote).sort(byCostDesc);
  const restGroups = groups.filter((group) => !group.hasActionNote).sort(byCostDesc);
  return [...actionGroups, ...restGroups];
}

const RESOLVED_VISIBLE_MIN = 5;

function groupDisplayLabel(group: CostLineGroup): string {
  const representative = group.members[0];
  return group.members.length > 1 ? `${COMPONENT_META[representative.type].label} ×${group.members.length}` : representative.label;
}

function GroupedResolvedRow({
  group,
  isGroupExpanded,
  onToggleGroupExpanded,
  isNoteOpen,
  onToggleNote,
  onToggleAlbPartialCost,
}: {
  group: CostLineGroup;
  isGroupExpanded: boolean;
  onToggleGroupExpanded: () => void;
  isNoteOpen: boolean;
  onToggleNote: () => void;
  onToggleAlbPartialCost: (nodeId: string, next: boolean) => void;
}) {
  const representative = group.members[0];
  const isGrouped = group.members.length > 1;
  const title = groupDisplayLabel(group);
  const subtitle =
    representative.presetDisplayName ?? (isGrouped ? group.members.map((member) => member.label).join(" · ") : COMPONENT_META[representative.type].label);

  const actionTexts = Array.from(
    new Set(
      group.members.flatMap((member) =>
        member.partialNote ? splitPartialNote(member.partialNote).filter((segment) => segment.kind === "action").map((segment) => segment.text) : [],
      ),
    ),
  );

  const representativePartialSegments = representative.partialNote ? splitPartialNote(representative.partialNote) : [];
  const limitPartialTexts = representativePartialSegments.filter((segment) => segment.kind === "limit").map((segment) => segment.text);
  const freeTierTexts = representativePartialSegments.filter((segment) => segment.kind === "free-tier").map((segment) => segment.text);
  const excludedSplit = representative.excludedItemsNote ? splitLimitationNote(representative.excludedItemsNote) : null;

  const limitationTexts = [...(excludedSplit?.limitations ?? []), ...limitPartialTexts];
  const assumptionTexts = excludedSplit?.assumptions ?? [];
  const hasLimitMemo = limitationTexts.length > 0 || assumptionTexts.length > 0;
  const hasFreeTierMemo = freeTierTexts.length > 0;
  const memoCount = (hasLimitMemo ? 1 : 0) + (hasFreeTierMemo ? 1 : 0);

  const albFallbackMembers = group.members.filter((member) => member.albIsPartialCostFallback);

  return (
    <li className="flex flex-col gap-1 rounded border border-gray-200 px-2.5 py-1.5 text-xs dark:border-gray-700">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 break-words font-medium text-gray-800 dark:text-gray-100">{title}</p>
        <span className="flex shrink-0 items-center gap-1.5">
          <span className="font-medium text-gray-700 dark:text-gray-200">월 ${formatMonthlyCostUsd(group.totalMonthlyCostUsd)}</span>
          {albFallbackMembers.length > 0 && (
            <button
              type="button"
              onClick={() => albFallbackMembers.forEach((member) => onToggleAlbPartialCost(member.nodeId, false))}
              className="whitespace-nowrap rounded border border-gray-300 px-1.5 py-0.5 text-[10px] text-gray-500 hover:border-blue-400 hover:text-blue-600 dark:border-gray-600 dark:text-gray-400 dark:hover:border-blue-400 dark:hover:text-blue-400"
            >
              끄기
            </button>
          )}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[11px] text-gray-400 dark:text-gray-400">{subtitle}</p>
        <span className="flex shrink-0 items-center gap-2">
          {memoCount > 0 && (
            <button
              type="button"
              aria-expanded={isNoteOpen}
              onClick={onToggleNote}
              className="flex items-center gap-0.5 whitespace-nowrap text-[11px] text-blue-600 hover:underline dark:text-blue-400"
            >
              <InfoDotIcon />
              <span>메모 {memoCount}</span>
              <span aria-hidden="true">{isNoteOpen ? "▲" : "▾"}</span>
            </button>
          )}
          {isGrouped && (
            <button
              type="button"
              aria-expanded={isGroupExpanded}
              onClick={onToggleGroupExpanded}
              className="whitespace-nowrap text-[11px] text-gray-500 hover:text-blue-600 dark:text-gray-400 dark:hover:text-blue-400"
            >
              {isGroupExpanded ? "개별 가격 접기 ▲" : "개별 가격 보기 ▾"}
            </button>
          )}
        </span>
      </div>

      {actionTexts.map((text) => (
        <CostBadge key={text}>{text}</CostBadge>
      ))}

      {isNoteOpen && (
        <div className="flex flex-col gap-1 rounded bg-gray-50 px-1.5 py-1 text-[11px] text-gray-500 dark:bg-gray-800 dark:text-gray-400">
          {assumptionTexts.length > 0 && (
            <p className="break-keep [overflow-wrap:anywhere]">
              <span className="font-medium text-gray-600 dark:text-gray-300">가정</span> {assumptionTexts.join(" · ")}
            </p>
          )}
          {limitationTexts.length > 0 && (
            <p className="break-keep [overflow-wrap:anywhere]">
              <span className="font-medium text-gray-600 dark:text-gray-300">미반영</span> {limitationTexts.join(" · ")}
            </p>
          )}
          {hasFreeTierMemo && (
            <p className="break-keep [overflow-wrap:anywhere]">
              <span className="font-medium text-gray-600 dark:text-gray-300">무료 제공량</span> {freeTierTexts.join(" · ")}
            </p>
          )}
        </div>
      )}

      {isGroupExpanded && (
        <ul className="mt-0.5 flex flex-col gap-0.5 border-l border-gray-200 pl-2 dark:border-gray-700">
          {group.members.map((member) => (
            <li key={member.nodeId} className="flex items-center justify-between gap-2 text-[11px] text-gray-500 dark:text-gray-400">
              <span className="min-w-0 truncate">{member.label}</span>
              <span className="shrink-0">월 ${formatMonthlyCostUsd(member.monthlyCostUsd ?? 0)}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function UnresolvedRow({
  line,
  actionLabel,
  onAction,
}: {
  line: NodeCostLine;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <li className="flex items-center justify-between gap-2 rounded border border-gray-200 px-2.5 py-1.5 text-xs dark:border-gray-700">
      <div className="min-w-0">
        <p className="truncate font-medium text-gray-800 dark:text-gray-100">{line.label}</p>
        <p className="truncate text-[11px] text-gray-400 dark:text-gray-500">
          {COMPONENT_META[line.type].label} · {line.unresolvedNote}
        </p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="shrink-0 whitespace-nowrap rounded border border-gray-300 px-2 py-1 text-[11px] font-medium text-gray-600 hover:border-blue-400 hover:text-blue-600 dark:border-gray-600 dark:text-gray-300 dark:hover:border-blue-400 dark:hover:text-blue-400"
        >
          {actionLabel}
        </button>
      )}
    </li>
  );
}

/**
 * M2 디자인 개선: 가격 출처·무료 제공량 설명은 내용이 길어서 상단에 항상 펼쳐 두면 정보 밀도가
 * 너무 높아진다 — 그렇다고 숨기면(툴팁 등) 가정을 알리는 핵심 문구가 안 보일 위험이 있으니,
 * 기본은 접어두되 펼치면 원문 그대로 보여주는 토글로 둔다(지우는 게 아니라 접는 것뿐).
 */
function PricingDetailDisclosure({ summary }: { summary: ArchitectureCostSummary }) {
  const [isOpen, setIsOpen] = useState(false);
  const detailId = useId();

  return (
    <div>
      <p className="text-[11px] text-gray-400 dark:text-gray-400">
        가격 기준일 {formatPricingDate(summary.pricingFetchedAt)} · {summary.pricingRegion ?? "리전 미상"} · 온디맨드
      </p>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={detailId}
        onClick={() => setIsOpen((prev) => !prev)}
        className="mt-0.5 flex w-full items-center justify-between text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
      >
        <span>{isOpen ? "가정·출처 접기" : "가정·출처 자세히 보기"}</span>
        <span aria-hidden="true">{isOpen ? "▲" : "▾"}</span>
      </button>
      {isOpen && (
        <div id={detailId} className="mt-1.5 flex flex-col gap-1.5 text-[11px] text-gray-400 dark:text-gray-500">
          <p>
            <span className="font-medium text-gray-500 dark:text-gray-400">가격 출처</span>
            <br />
            ALB·Fargate·NAT Gateway·Lambda는 us-east-1 기준으로 별도 확인한 가격이고(NAT Gateway는
            2026-12-08, Lambda는 2026-12-10 확인), CDN(CloudFront)은 AWS 리전이 아니라 &ldquo;대한민국
            포함&rdquo; 가격 그룹 기준이에요.
          </p>
          <p>
            <span className="font-medium text-gray-500 dark:text-gray-400">무료 제공량</span>
            <br />
            CDN·Lambda 비용에는 각 서비스의 상시 무료 제공량이 반영돼 있어요(행 아래 참고).
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * "예상 비용" 탭 — 트래픽 전파 엔진이 아니라 ArchitectureCanvas가 보내주는 집계 결과(F1)만 그린다.
 * 노드별 월 비용은 프리셋표/사용량 계산에서 나온 값이라, 캔버스 쪽(ArchitectureCanvas)에서 한 번만
 * 계산해 올려보내고(onCostSummaryChange), 이 패널은 받은 값을 보여주기만 한다.
 *
 * F5: 어떤 상태에서도 "일부만 계산된 합계"가 하한값 표기 없이 나오지 않는 게 원칙(문서 A1) — 그래서
 * summary.isLowerBound가 true면 숫자 자체에 "최소"/"이상"을 붙이고, 막대·그룹으로 뭐가 빠졌는지도 보여준다.
 */
export function CostPanel({
  summary,
  onFocusNodes,
  onToggleAlbPartialCost,
}: {
  summary: ArchitectureCostSummary | null;
  onFocusNodes: (nodeIds: string[]) => void;
  onToggleAlbPartialCost: (nodeId: string, next: boolean) => void;
}) {
  // M3: 메모 펼침/목록 접기 상태 — early return보다 먼저 선언해야 Hooks 규칙을 지킨다.
  const [allNotesOpen, setAllNotesOpen] = useState(false);
  const [rowNoteOverrides, setRowNoteOverrides] = useState<Record<string, boolean>>({});
  const [expandedGroupKeys, setExpandedGroupKeys] = useState<Set<string>>(new Set());
  const [showAllResolved, setShowAllResolved] = useState(false);

  function isRowNoteOpen(key: string): boolean {
    return rowNoteOverrides[key] ?? allNotesOpen;
  }
  function toggleRowNote(key: string) {
    setRowNoteOverrides((prev) => ({ ...prev, [key]: !isRowNoteOpen(key) }));
  }
  function toggleAllNotes() {
    setAllNotesOpen((prev) => !prev);
    // "메모 모두 펼치기/접기"는 개별 토글을 덮어쓰는 스위치다 — 이전에 손으로 연/닫은 행이 남아있으면
    // 그 행만 눌러도 전체 스위치를 거스르게 되어 헷갈린다.
    setRowNoteOverrides({});
  }
  function toggleGroupExpanded(key: string) {
    setExpandedGroupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  if (!summary || summary.lines.length === 0) {
    return <p className="p-3 text-xs text-gray-400 dark:text-gray-500">캔버스에 컴포넌트를 추가하면 여기에 비용이 표시돼요.</p>;
  }

  const eligibleLines = summary.lines.filter(isEligibleLine);
  const costFreeLines = summary.lines.filter((line) => line.costFree);
  const resolvedLines = eligibleLines.filter((line) => line.monthlyCostUsd !== undefined);
  const needsPresetLines = eligibleLines.filter((line) => line.unresolvedReason === "needs-preset");
  const needsInputLines = eligibleLines.filter((line) => line.unresolvedReason === "needs-input");
  const notSupportedLines = eligibleLines.filter((line) => line.unresolvedReason === "not-supported");

  const resolvedGroups = sortCostLineGroups(buildCostLineGroups(resolvedLines));
  const visibleActionCount = resolvedGroups.filter((group) => group.hasActionNote).length;
  const visibleResolvedCount = Math.max(RESOLVED_VISIBLE_MIN, visibleActionCount);
  const visibleResolvedGroups = resolvedGroups.slice(0, visibleResolvedCount);
  const hiddenResolvedGroups = resolvedGroups.slice(visibleResolvedCount);
  const hiddenResolvedTotalUsd = hiddenResolvedGroups.reduce((sum, group) => sum + group.totalMonthlyCostUsd, 0);
  const hiddenResolvedNames = hiddenResolvedGroups.map((group) => groupDisplayLabel(group));

  // 2단계 후속(M3에서 묶음 기준으로 다시 계산): "가장 큰 비용 항목과 비중" — 묶음 중 월 비용이 가장 큰 것 하나.
  const biggestGroup =
    summary.totalMonthlyCostUsd > 0
      ? resolvedGroups.reduce((max, group) => (group.totalMonthlyCostUsd > (max?.totalMonthlyCostUsd ?? -Infinity) ? group : max), null as CostLineGroup | null)
      : null;
  const biggestGroupSharePercent = biggestGroup ? (biggestGroup.totalMonthlyCostUsd / summary.totalMonthlyCostUsd) * 100 : null;

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 dark:bg-gray-900">
      {/* 채움색은 디자인에서 받은 정확한 값(#f5f7ff)을 그대로 쓴다 — 가장 가까운 Tailwind 팔레트 값이 아니다. */}
      <div className="rounded-lg border border-blue-200 bg-[#f5f7ff] p-3 dark:border-blue-800 dark:bg-blue-950/60">
        {/* 1순위: 항상 크게 — 총액 + 하한값 배지 + 한 줄 안내 */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 dark:text-gray-400">월 예상 비용</span>
          {summary.isLowerBound && (
            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              하한값 · 일부만 계산
            </span>
          )}
        </div>
        <p className="mt-1 text-2xl font-semibold text-[#364FC7] dark:text-gray-100">
          ${formatMonthlyCostUsd(summary.totalMonthlyCostUsd)}
          {summary.isLowerBound && <span className="ml-1 text-sm font-normal text-gray-500 dark:text-gray-200">이상</span>}
        </p>
        <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">빠진 항목이 채워지면 이 값이 올라가요.</p>

        <div className="my-2.5 border-t border-blue-200 dark:border-blue-800" />

        {/* 2순위: 계산 대상 + 막대 + 범례 */}
        <p className="text-[11px] text-gray-500 dark:text-gray-400">
          계산 대상 {summary.eligibleCount}개 중 {summary.resolvedCount}개 반영
        </p>
        <div className="mt-2 flex gap-0.5">
          {eligibleLines.map((line) => (
            <CostBarCell key={line.nodeId} line={line} />
          ))}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-gray-500 dark:text-gray-400">
          <span>
            <span className="dark:text-[#8FA3FF]">■</span> 반영 {resolvedLines.length}
          </span>
          <span>▫ 프리셋 필요 {needsPresetLines.length}</span>
          <span>▦ 준비 중 {needsInputLines.length + notSupportedLines.length}</span>
        </div>

        <div className="my-2.5 border-t border-blue-200 dark:border-blue-800" />

        {/* 3순위: 작게 — 가장 큰 비용 항목 */}
        {biggestGroup && biggestGroupSharePercent !== null && (
          <p className="text-[10px] text-gray-400 dark:text-gray-400">
            가장 큰 비용 항목:{" "}
            <span className="dark:text-gray-200">
              {groupDisplayLabel(biggestGroup)} ({biggestGroupSharePercent.toFixed(0)}%)
            </span>
          </p>
        )}
      </div>

      {/* 가격 기준일·가정/출처는 총액 요약과 섞이지 않도록 독립된 카드로 분리한다(2026-12-13). */}
      <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
        <PricingDetailDisclosure summary={summary} />
      </div>

      {resolvedLines.length > 0 && (
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">반영됨 · {resolvedLines.length}</p>
            <button
              type="button"
              onClick={toggleAllNotes}
              className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              메모 모두 {allNotesOpen ? "접기" : "펼치기"}
            </button>
          </div>
          <ul className="flex flex-col gap-1.5">
            {(showAllResolved ? resolvedGroups : visibleResolvedGroups).map((group) => (
              <GroupedResolvedRow
                key={group.key}
                group={group}
                isGroupExpanded={expandedGroupKeys.has(group.key)}
                onToggleGroupExpanded={() => toggleGroupExpanded(group.key)}
                isNoteOpen={isRowNoteOpen(group.key)}
                onToggleNote={() => toggleRowNote(group.key)}
                onToggleAlbPartialCost={onToggleAlbPartialCost}
              />
            ))}
          </ul>
          {hiddenResolvedGroups.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAllResolved((prev) => !prev)}
              className="mt-1.5 text-left text-[11px] text-blue-600 hover:underline dark:text-blue-400"
            >
              {showAllResolved ? "접기" : `나머지 ${hiddenResolvedGroups.length}개 보기 · ${hiddenResolvedNames.join("·")} · 월 $${formatMonthlyCostUsd(hiddenResolvedTotalUsd)}`}
            </button>
          )}
        </div>
      )}

      {needsPresetLines.length > 0 && (
        <CostGroup title={`프리셋을 고르면 계산돼요 · ${needsPresetLines.length}`}>
          {needsPresetLines.map((line) => (
            <UnresolvedRow key={line.nodeId} line={line} actionLabel="프리셋 선택" onAction={() => onFocusNodes([line.nodeId])} />
          ))}
        </CostGroup>
      )}

      {needsInputLines.length > 0 && (
        <CostGroup title={`가격 데이터가 아직 없어요 · ${needsInputLines.length}`}>
          {needsInputLines.map((line) =>
            line.type === "LOAD_BALANCER" ? (
              <UnresolvedRow
                key={line.nodeId}
                line={line}
                actionLabel="고정 요금만 반영"
                onAction={() => onToggleAlbPartialCost(line.nodeId, true)}
              />
            ) : (
              <UnresolvedRow key={line.nodeId} line={line} />
            ),
          )}
        </CostGroup>
      )}

      {notSupportedLines.length > 0 && (
        <div className="rounded-lg border border-gray-200 p-2.5 text-xs dark:border-gray-700">
          <p className="font-semibold text-gray-700 dark:text-gray-200">가격 계산을 아직 지원하지 않아요 · {notSupportedLines.length}</p>
          <p className="mt-1 text-[11px] text-gray-400 dark:text-gray-500">아래 서비스는 합계에 들어가지 않았어요. 그래서 위 금액은 하한값이에요.</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {Array.from(new Set(notSupportedLines.map((line) => COMPONENT_META[line.type].label))).map((label) => (
              <span
                key={label}
                className="rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      )}

      <details className="rounded-lg border border-gray-200 p-2 text-xs dark:border-gray-700">
        <summary className="cursor-pointer font-medium text-gray-600 dark:text-gray-300">계산에 안 들어간 항목</summary>
        <p className="mt-1 text-gray-400 dark:text-gray-500">
          스토리지·IOPS 요금은 아직 반영되지 않았어요. CDN 없이 ALB/EC2/Fargate/Lambda/API
          Gateway/ECS/App Runner/Elastic Beanstalk가 사용자에게 직접 응답하는 경로의 인터넷 데이터
          전송(아웃바운드) 요금은 반영됐어요(CDN을 거치는 경로는 CloudFront 자체 요금에 이미
          포함돼요).
        </p>
      </details>

      {costFreeLines.length > 0 && <CostFreeGroup lines={costFreeLines} />}

      {summary.costAssumptions.length > 0 && (
        <div className="rounded-lg border border-dashed border-gray-300 p-2 text-[11px] text-gray-500 dark:border-gray-600 dark:text-gray-400">
          <p className="mb-1 font-medium text-gray-600 dark:text-gray-300">비용에 영향을 주는 주요 가정</p>
          <ul className="flex flex-col gap-0.5">
            {summary.costAssumptions.map((assumption) => (
              <li key={assumption.label}>
                <span className="font-medium text-gray-600 dark:text-gray-300">{assumption.label}:</span> {assumption.note}
              </li>
            ))}
          </ul>
        </div>
      )}

      {summary.assumptionUserNodeId && (
        <div className="rounded-lg border border-dashed border-gray-300 p-2 text-[11px] text-gray-500 dark:border-gray-600 dark:text-gray-400">
          <p>
            가정: {summary.assumptionAvgRps ?? "미입력"} RPS · 응답 {summary.assumptionAvgResponseSizeKb}KB
            {summary.assumptionAvgResponseSizeIsDefault && (
              <span className="ml-1 rounded bg-gray-100 px-1 py-0.5 text-gray-500 dark:bg-gray-700 dark:text-gray-400">기본값</span>
            )}
          </p>
          <button
            type="button"
            onClick={() => onFocusNodes([summary.assumptionUserNodeId!])}
            className="mt-1 text-blue-600 hover:underline dark:text-blue-400"
          >
            사용자 노드에서 수정
          </button>
        </div>
      )}
    </div>
  );
}
