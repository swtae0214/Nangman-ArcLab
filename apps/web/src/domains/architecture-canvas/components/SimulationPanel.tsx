"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { computeIamRoleInfo, type ArchitectureGraph, type SimulationRunSummary } from "@nangman/shared-types";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useDeleteSimulationRun, useFailureScenarios, useRunSimulation, useSimulationRuns } from "../hooks/useSimulation";

const IAM_ROLE_BLOCKED_SCENARIO_CODE = "IAM_ROLE_BLOCKED";

const SECONDS_PER_DAY = 86_400;
const MAX_COMPARE_SELECTION = 2;

/**
 * 0단계: estimatedAvailabilityPercent를 이 패널 세 곳(실행 기록 목록/비교/상세)에서 각자
 * `.toFixed(3)`·`.toFixed(2)`로 따로 불러서 "100.00% vs 100.000%"처럼 같은 값이 다르게 보이던
 * 문제 — 셋 다 이 함수로 통일한다(가용성은 소수점 아래가 중요해서 3자리를 기준으로 삼는다).
 */
function formatAvailabilityPercent(percent: number): string {
  return percent.toFixed(3);
}

/** B9: 초 단위 raw 입력("2592000") 대신 의미가 바로 와닿는 기간 단위로 고르게 한다. */
const OBSERVATION_PERIOD_OPTIONS = [
  { label: "1일", seconds: SECONDS_PER_DAY },
  { label: "7일", seconds: 7 * SECONDS_PER_DAY },
  { label: "30일", seconds: 30 * SECONDS_PER_DAY },
];

function formatRunTimestamp(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** 선택 바에서 삭제를 누르면 6초간 되돌릴 수 있게 미뤄둔 배치. */
type PendingDelete = { ids: string[]; batchId: number };

const UNDO_WINDOW_MS = 6_000;

const formSchema = z.object({
  targetAvailability: z.number().min(0).max(100),
  failureScenarioCode: z.string(),
  /** 18단계: "IAM 역할 차단" 시나리오일 때만 의미가 있다 — 필수 여부는 IAM 노드 개수에 따라
   *  달라져서(0/1/2개 이상) zod가 아니라 "실험 실행" 버튼 비활성화로 막는다. */
  targetNodeId: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

function formatLatency(ms: number | null): string {
  return ms === null ? "계산 불가(포화)" : `${ms.toFixed(1)}ms`;
}

/** 처리량이 0이면 지연 숫자는 의미가 없다("요청을 하나도 못 처리했는데 응답은 빠르다"로 오해됨) —
 *  이땐 지연 대신 "—"를 보여주고, 호출한 쪽에서 별도 안내 문구를 덧붙인다. */
function formatPhaseLatency(endToEndLatencyMs: number | null, throughputRps: number): string {
  return throughputRps === 0 ? "—" : formatLatency(endToEndLatencyMs);
}

/** 장애 지속시간(초) → 분/시간 단위로 바꿔서 보여준다. */
function formatDurationSec(sec: number): string {
  if (sec % 3600 === 0 && sec >= 3600) return `${sec / 3600}시간`;
  if (sec % 60 === 0 && sec >= 60) return `${sec / 60}분`;
  return `${sec}초`;
}

/** P3: 실행 이력·비교표의 비용 — 천 단위 쉼표, 소수점은 안 보여준다(원래도 추정치라 센트 단위가 의미 없다). */
function formatMonthlyCost(usd: number): string {
  return `$${Math.round(usd).toLocaleString("en-US")}`;
}

/** P3: 장애 시나리오 코드 → 실행 이력 행의 제목으로 쓸 이름. 평상시 실행은 "장애 없음"으로 보여준다
 *  (입력 폼 select의 "없음 (평상시만 계산)"과는 다른, 이력 목록 전용 문구).
 *  18단계: "IAM 역할 차단"은 역할이 여러 개일 수 있어서, 시나리오 이름만으로는 이력에서 어느 역할을
 *  차단한 실행인지 구분이 안 됐다 — targetNodeId로 현재 그래프의 역할 라벨을 찾아 같이 보여준다.
 *  그 역할이 이미 지워졌으면(그래프에 더 이상 없으면) "역할 삭제됨"으로 표시한다. */
function scenarioTitle(
  code: string | undefined,
  scenarios: { code: string; displayName: string }[] | undefined,
  targetNodeId: string | undefined,
  iamRoles: { nodeId: string; label: string }[],
): string {
  if (!code) return "장애 없음";
  const base = scenarios?.find((scenario) => scenario.code === code)?.displayName ?? code;
  if (code !== IAM_ROLE_BLOCKED_SCENARIO_CODE || !targetNodeId) return base;
  const role = iamRoles.find((candidate) => candidate.nodeId === targetNodeId);
  return `${base} · ${role?.label ?? "역할 삭제됨"}`;
}

function TrashIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path d="M3 6h18" strokeLinecap="round" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" strokeLinecap="round" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 11v6M14 11v6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 삭제 직후 6초 동안 보여주는 되돌리기 토스트. 호출부에서 `key={batchId}`로 매번 새로
 * 마운트해 진행 막대가 처음부터 다시 줄어들게 한다(그래서 이 안에서는 true로 바꾸기만 한다).
 */
function DeleteUndoToast({ count, onUndo }: { count: number; onUndo: () => void }) {
  const [shrink, setShrink] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setShrink(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div role="status" className="flex shrink-0 flex-col gap-2 border-t border-gray-200 bg-gray-900 p-3 text-xs text-white dark:border-gray-700">
      <div className="flex items-center gap-3">
        <span>{count}개를 삭제했어요</span>
        <button type="button" onClick={onUndo} className="font-medium text-blue-300 underline hover:text-blue-200">
          되돌리기
        </button>
      </div>
      <div className="h-1 w-full overflow-hidden rounded bg-gray-700">
        <div
          className={`h-full bg-blue-400 transition-[width] ease-linear ${shrink ? "w-0" : "w-full"}`}
          style={{ transitionDuration: `${UNDO_WINDOW_MS}ms` }}
        />
      </div>
    </div>
  );
}

/**
 * 5단계 핵심 화면: 요구사항을 입력하면 검증(3단계) + 큐잉 계산(4단계) + 장애 주입을 한 번에 실행한다.
 * (원래 설계된 "RequirementForm"을 4주차엔 미뤘던 걸 여기서 실제로 만든다.)
 */
export function SimulationPanel({
  architectureId,
  graph,
  entryAvgRps,
  entryUserNodeId,
  initialPrefill,
  onFocusNodes,
}: {
  architectureId: string;
  /** 18단계: "IAM 역할 차단" 시나리오의 역할 선택 드롭다운이 캔버스의 IAM 노드 목록을 읽어야 해서 추가. */
  graph: ArchitectureGraph;
  /** F8(A3): 사용자(USER) 노드의 평균 RPS — 트래픽 입력의 단일 출처. 여기서는 읽기 전용으로만 쓴다. */
  entryAvgRps?: number;
  entryUserNodeId?: string;
  /** 18단계: IAM 노드 인스펙터의 "장애 주입"에서 들어왔을 때, 장애 시나리오·역할을 미리 채워 넣는다. */
  initialPrefill?: { failureScenarioCode: string; targetNodeId?: string } | null;
  onFocusNodes: (nodeIds: string[]) => void;
}) {
  const failureScenariosQuery = useFailureScenarios();
  const runSimulation = useRunSimulation(architectureId);
  const runsQuery = useSimulationRuns(architectureId);
  const deleteRun = useDeleteSimulationRun(architectureId);
  const [selectedRunIds, setSelectedRunIds] = useState<string[]>([]);
  // B9: 2개를 고른다고 표가 바로 뜨면 "왜 떴는지" 헷갈려서, 명시적으로 "비교" 버튼을 눌러야 뜨게 한다.
  const [isComparing, setIsComparing] = useState(false);
  // P3: 관찰 기간은 select 대신 세그먼트 버튼으로 고르지만, 저장되는 값은 그대로 초 단위다.
  const [observationPeriodSec, setObservationPeriodSec] = useState(30 * SECONDS_PER_DAY);
  // 비교는 2개까지지만, 삭제를 위해 선택 자체는 3개 이상도 허용한다 — 바의 보조문구로 이유를 알려준다.
  const toggleRunSelection = (runId: string) => {
    setIsComparing(false);
    setSelectedRunIds((prev) => (prev.includes(runId) ? prev.filter((id) => id !== runId) : [...prev, runId]));
  };
  const clearSelection = () => {
    setSelectedRunIds([]);
    setIsComparing(false);
  };

  // 실행 이력이 테스트를 반복할수록 쌓이는 문제 — 선택한 걸 바로 지울 수 있게 한다(최근 20개가
  // 넘으면 서버가 가장 오래된 것부터 알아서 지우지만, 그 전에 치우고 싶을 때는 이걸로).
  // 확인창 대신 되돌리기 토스트를 쓴다 — 누르는 순간 목록에서만 숨기고, 6초 뒤에야 실제로 서버에서 지운다.
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const pendingDeleteTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commitPendingDelete = (batch: PendingDelete) => {
    batch.ids.forEach((id) => deleteRun.mutate(id));
  };

  const handleDeleteSelected = () => {
    if (pendingDeleteTimeoutRef.current) {
      clearTimeout(pendingDeleteTimeoutRef.current);
      pendingDeleteTimeoutRef.current = null;
    }
    // 토스트가 떠 있는 동안 또 삭제하면, 앞의 배치를 먼저 확정하고 새 토스트로 교체한다.
    setPendingDelete((previous) => {
      if (previous) commitPendingDelete(previous);
      return null;
    });

    const ids = selectedRunIds;
    const batch: PendingDelete = { ids, batchId: Date.now() };
    setSelectedRunIds([]);
    setIsComparing(false);
    setPendingDelete(batch);
    pendingDeleteTimeoutRef.current = setTimeout(() => {
      commitPendingDelete(batch);
      setPendingDelete(null);
      pendingDeleteTimeoutRef.current = null;
    }, UNDO_WINDOW_MS);
  };

  const handleUndoDelete = () => {
    if (pendingDeleteTimeoutRef.current) {
      clearTimeout(pendingDeleteTimeoutRef.current);
      pendingDeleteTimeoutRef.current = null;
    }
    setPendingDelete(null);
  };

  useEffect(() => {
    return () => {
      if (pendingDeleteTimeoutRef.current) clearTimeout(pendingDeleteTimeoutRef.current);
    };
  }, []);

  const visibleRuns = runsQuery.data?.filter((run) => !pendingDelete?.ids.includes(run.id));
  const selectedRuns = selectedRunIds
    .map((runId) => runsQuery.data?.find((run) => run.id === runId))
    .filter((run): run is SimulationRunSummary => run !== undefined);
  const selectionSubtitle =
    selectedRunIds.length === 1
      ? "비교하려면 하나 더 고르세요"
      : selectedRunIds.length === 2
        ? "비교하거나 삭제할 수 있어요"
        : selectedRunIds.length >= 3
          ? "비교는 2개까지만 할 수 있어요"
          : "";
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      targetAvailability: 99.9,
      failureScenarioCode: "",
      targetNodeId: "",
    },
  });
  const targetAvailability = useWatch({ control, name: "targetAvailability" });
  const failureScenarioCode = useWatch({ control, name: "failureScenarioCode" });
  const targetNodeId = useWatch({ control, name: "targetNodeId" });
  const isIamRoleBlockScenario = failureScenarioCode === IAM_ROLE_BLOCKED_SCENARIO_CODE;

  // 18단계: "IAM 역할 차단"의 역할 선택 드롭다운 — 그래프의 IAM 노드와, 각 역할을 쓰는 서버 수를
  // 구한다(0대면 선택지에서 비활성화 — 차단해도 영향받는 서버가 없어서).
  const iamRoles = useMemo(
    () =>
      graph.nodes
        .filter((node) => node.type === "IAM")
        .map((node) => ({ nodeId: node.id, label: node.data.label, connectedServerCount: computeIamRoleInfo(graph, node.id).computeNodes.length })),
    [graph],
  );

  // IAM 인스펙터의 "장애 주입"에서 역할을 미리 채워 넣고 들어왔는지 — 켜져 있으면 드롭다운 대신
  // 칩으로 보여주고, "변경"을 누르면 꺼서 드롭다운으로 되돌린다.
  const [cameFromInspector, setCameFromInspector] = useState(false);

  useEffect(() => {
    if (!initialPrefill) return;
    setValue("failureScenarioCode", initialPrefill.failureScenarioCode);
    setValue("targetNodeId", initialPrefill.targetNodeId ?? "");
    // initialPrefill은 IAM 인스펙터 클릭이라는 외부 이벤트(부모의 props 변화)에 반응하는 구독이라,
    // 렌더에서 바로 파생시킬 수 있는 상태가 아니다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCameFromInspector(initialPrefill.targetNodeId !== undefined);
  }, [initialPrefill, setValue]);

  // 시나리오를 "IAM 역할 차단"이 아닌 다른 걸로 바꾸면 역할 선택을 초기화한다 — 사용자의 select
  // 조작(외부 폼 상태)에 반응하는 구독이다.
  // previousScenarioCodeRef로 "진짜 바뀐 경우"만 골라낸다 — 그냥 비교 없이 매 렌더 체크하면,
  // 인스펙터 프리필 직후(마운트 시 아직 setValue가 반영되기 전 렌더)에도 이 effect가 같은
  // 커밋에서 함께 실행되면서 프리필 값을 바로 지워버리는 문제가 있었다.
  const previousScenarioCodeRef = useRef(failureScenarioCode);
  useEffect(() => {
    const previousScenarioCode = previousScenarioCodeRef.current;
    previousScenarioCodeRef.current = failureScenarioCode;
    if (previousScenarioCode === failureScenarioCode) return;
    if (!isIamRoleBlockScenario) {
      setValue("targetNodeId", "");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCameFromInspector(false);
    }
  }, [failureScenarioCode, isIamRoleBlockScenario, setValue]);

  // IAM 노드가 하나뿐이면 드롭다운 없이 자동으로 선택하고, 선택한 역할 노드가 캔버스에서
  // 지워지면(또는 애초에 없으면) 선택을 해제해 위 자동 선택 규칙이 다시 적용되게 한다.
  useEffect(() => {
    if (!isIamRoleBlockScenario || cameFromInspector) return;
    const stillExists = iamRoles.some((role) => role.nodeId === targetNodeId);
    if (targetNodeId && !stillExists) {
      setValue("targetNodeId", "");
      return;
    }
    if (!targetNodeId && iamRoles.length === 1) {
      setValue("targetNodeId", iamRoles[0]!.nodeId);
    }
  }, [isIamRoleBlockScenario, cameFromInspector, iamRoles, targetNodeId, setValue]);

  const selectedIamRole = iamRoles.find((role) => role.nodeId === targetNodeId);
  // 역할이 2개 이상이라 드롭다운에서 직접 골라야 하는데 아직 안 골랐으면 실행을 막는다.
  const isIamRoleSelectionMissing = isIamRoleBlockScenario && !cameFromInspector && iamRoles.length > 1 && !targetNodeId;

  const onSubmit = handleSubmit((values) => {
    if (entryAvgRps === undefined) return;
    runSimulation.mutate({
      targetAvailability: values.targetAvailability,
      expectedRps: entryAvgRps,
      observationPeriodSec,
      ...(values.failureScenarioCode ? { failureScenarioCode: values.failureScenarioCode } : {}),
      ...(values.failureScenarioCode === IAM_ROLE_BLOCKED_SCENARIO_CODE && values.targetNodeId ? { targetNodeId: values.targetNodeId } : {}),
    });
  });

  const result = runSimulation.data;

  // 비교표가 이력 목록 맨 아래에 인라인으로 뜨면 스크롤해야 보였던 문제 — 패널 좌측에 뜨는
  // 팝업으로 바꾼다. 우측 패널이 "접힌 채 호버로만 미리보기"되는 모드에서는 그 미리보기 영역
  // 자체가 overflow-hidden이라 absolute로는 잘려서, document.body로 포털링해 피해간다.
  // (getBoundingClientRect는 overflow로 가려진 상태와 무관하게 실제 레이아웃 위치를 돌려준다.)
  const panelRootRef = useRef<HTMLDivElement>(null);
  const comparePopupRef = useRef<HTMLDivElement>(null);
  const [comparePopupPos, setComparePopupPos] = useState<{ top: number; right: number } | null>(null);

  useEffect(() => {
    // isComparing이 꺼지면 렌더 조건(`isComparing &&`)이 이미 팝업을 안 보여주므로, 남은
    // comparePopupPos 값은 다음에 다시 열릴 때 updatePosition()이 덮어쓸 때까지 그냥 둔다.
    if (!isComparing) return;
    const updatePosition = () => {
      const rect = panelRootRef.current?.getBoundingClientRect();
      if (!rect) return;
      setComparePopupPos({ top: rect.top + 8, right: window.innerWidth - rect.left + 8 });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    const resizeObserver = new ResizeObserver(updatePosition);
    if (panelRootRef.current) resizeObserver.observe(panelRootRef.current);
    return () => {
      window.removeEventListener("resize", updatePosition);
      resizeObserver.disconnect();
    };
  }, [isComparing]);

  useEffect(() => {
    if (!isComparing) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (comparePopupRef.current && !comparePopupRef.current.contains(event.target as Node)) {
        setIsComparing(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsComparing(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isComparing]);

  return (
    <div ref={panelRootRef} className="relative flex h-full flex-col dark:bg-gray-900">
    {selectedRuns.length === MAX_COMPARE_SELECTION &&
      isComparing &&
      comparePopupPos &&
      createPortal(
        <div
          ref={comparePopupRef}
          role="dialog"
          aria-modal="true"
          aria-label="실행 기록 비교"
          style={{ position: "fixed", top: comparePopupPos.top, right: comparePopupPos.right }}
          className="z-50 max-h-[75vh] w-80 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-900"
        >
        <div className="flex items-center justify-between border-b border-gray-200 px-3 py-2 dark:border-gray-700">
          <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">실행 기록 비교</p>
          <button
            type="button"
            onClick={() => setIsComparing(false)}
            aria-label="비교 닫기"
            className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-200"
          >
            ✕
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700">
                <th className="p-2 text-left font-medium text-gray-500 dark:text-gray-400"> </th>
                {selectedRuns.map((run) => (
                  <th key={run.id} className="p-2 text-left font-medium text-gray-700 dark:text-gray-200">
                    {formatRunTimestamp(run.createdAt)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-gray-100 dark:border-gray-800">
                <td className="p-2 text-gray-500 dark:text-gray-400">목표 가용성</td>
                {selectedRuns.map((run) => (
                  <td key={run.id} className="p-2 text-gray-700 dark:text-gray-200">
                    {run.targetAvailability}%
                  </td>
                ))}
              </tr>
              <tr className="border-b border-gray-100 dark:border-gray-800">
                <td className="p-2 text-gray-500 dark:text-gray-400">추정 가용성</td>
                {selectedRuns.map((run) => (
                  <td key={run.id} className="p-2 text-gray-700 dark:text-gray-200">
                    {formatAvailabilityPercent(run.estimatedAvailabilityPercent)}%
                  </td>
                ))}
              </tr>
              <tr className="border-b border-gray-100 dark:border-gray-800">
                <td className="p-2 text-gray-500 dark:text-gray-400">예상 RPS</td>
                {selectedRuns.map((run) => (
                  <td key={run.id} className="p-2 text-gray-700 dark:text-gray-200">
                    {run.expectedRps}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-gray-100 dark:border-gray-800">
                <td className="p-2 text-gray-500 dark:text-gray-400">장애 시나리오</td>
                {selectedRuns.map((run) => (
                  <td key={run.id} className="p-2 text-gray-700 dark:text-gray-200">
                    {scenarioTitle(run.failureScenarioCode, failureScenariosQuery.data, run.targetNodeId, iamRoles)}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-gray-100 dark:border-gray-800">
                <td className="p-2 text-gray-500 dark:text-gray-400">정적 검증</td>
                {selectedRuns.map((run) => (
                  <td
                    key={run.id}
                    className={run.validationPassed ? "p-2 text-emerald-600 dark:text-emerald-400" : "p-2 text-red-600 dark:text-red-400"}
                  >
                    {run.validationPassed ? "✓ 통과" : "⚠ 실패"}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-2 font-medium text-gray-700 dark:text-gray-200">월 예상 비용</td>
                {selectedRuns.map((run) => (
                  <td key={run.id} className="p-2 font-medium text-gray-700 dark:text-gray-200">
                    {formatMonthlyCost(run.estimatedMonthlyCostUsd)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          <p className="border-t border-gray-200 p-2 text-[11px] text-gray-500 dark:border-gray-700 dark:text-gray-400">
            비용 변화: {selectedRuns[1].estimatedMonthlyCostUsd - selectedRuns[0].estimatedMonthlyCostUsd >= 0 ? "+" : ""}
            {formatMonthlyCost(selectedRuns[1].estimatedMonthlyCostUsd - selectedRuns[0].estimatedMonthlyCostUsd)}
          </p>
        </div>
        </div>,
        document.body,
      )}
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        서버 대수와 요청량으로 대기 시간과 가용성을 계산해요. 장애를 가정해 볼 수도 있어요.
      </p>

      <form onSubmit={onSubmit} className="flex flex-col gap-2">
        <label className="text-xs font-medium text-gray-600 dark:text-gray-300">
          목표 가용성 (%)
          <input
            type="number"
            min={0}
            max={100}
            step="any"
            {...register("targetAvailability", { valueAsNumber: true })}
            className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          />
          {errors.targetAvailability && (
            <span className="mt-0.5 block text-[11px] text-red-500 dark:text-red-400">{errors.targetAvailability.message}</span>
          )}
        </label>

        {/* F8(A3): 트래픽 입력의 단일 출처는 사용자(USER) 노드라서, 여기서는 그 값을 읽기만 하고
            "사용자 노드에서 수정" 링크만 제공한다 — 이 탭만의 별도 RPS 입력은 두지 않는다. */}
        <div className="rounded border border-gray-200 px-2 py-1.5 text-xs dark:border-gray-700">
          <div className="flex items-center justify-between text-gray-600 dark:text-gray-300">
            <span className="font-medium">예상 RPS</span>
            <span className={entryAvgRps === undefined ? "text-red-500 dark:text-red-400" : "text-gray-800 dark:text-gray-100"}>
              {entryAvgRps ?? "미입력"} {entryAvgRps !== undefined && "RPS"}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-gray-400 dark:text-gray-500">
            사용자 노드에서 가져와요.{" "}
            {entryUserNodeId && (
              <button
                type="button"
                onClick={() => onFocusNodes([entryUserNodeId])}
                className="text-blue-600 hover:underline dark:text-blue-400"
              >
                사용자 노드에서 수정
              </button>
            )}
          </p>
        </div>

        <label className="text-xs font-medium text-gray-600 dark:text-gray-300">
          장애 시나리오 (선택)
          <select
            {...register("failureScenarioCode")}
            className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          >
            <option value="">없음 (평상시만 계산)</option>
            {failureScenariosQuery.data?.map((scenario) => (
              <option
                key={scenario.code}
                value={scenario.code}
                disabled={scenario.code === IAM_ROLE_BLOCKED_SCENARIO_CODE && iamRoles.length === 0}
              >
                {scenario.displayName}
              </option>
            ))}
          </select>
          {isIamRoleBlockScenario && iamRoles.length === 0 && (
            <p className="mt-0.5 text-[11px] text-gray-400 dark:text-gray-500">
              IAM 역할이 없어요. 구성도에 IAM 노드를 추가하면 쓸 수 있어요.
            </p>
          )}
        </label>

        {isIamRoleBlockScenario && iamRoles.length > 0 && (
          <div className="rounded border border-gray-200 px-2 py-1.5 dark:border-gray-700">
            {cameFromInspector && selectedIamRole ? (
              <>
                <label htmlFor="iam-role-chip" className="text-xs font-medium text-gray-600 dark:text-gray-300">
                  차단할 역할
                </label>
                <div id="iam-role-chip" className="mt-1 flex items-center justify-between gap-2 text-sm text-gray-800 dark:text-gray-100">
                  <span>
                    {selectedIamRole.label} · 서버 {selectedIamRole.connectedServerCount}대
                  </span>
                  <button
                    type="button"
                    onClick={() => setCameFromInspector(false)}
                    className="shrink-0 rounded border border-gray-300 px-2 py-0.5 text-[11px] font-medium text-gray-600 hover:border-blue-400 hover:text-blue-600 dark:border-gray-600 dark:text-gray-300"
                  >
                    변경
                  </button>
                </div>
                <p className="mt-0.5 text-[11px] text-gray-400 dark:text-gray-500">IAM 인스펙터에서 열었어요.</p>
              </>
            ) : iamRoles.length === 1 ? (
              <>
                <span className="text-xs font-medium text-gray-600 dark:text-gray-300">차단할 역할</span>
                <p className="mt-1 text-sm text-gray-800 dark:text-gray-100">
                  {iamRoles[0]!.label} · 서버 {iamRoles[0]!.connectedServerCount}대
                </p>
                <p className="mt-0.5 text-[11px] text-gray-400 dark:text-gray-500">IAM 역할이 하나라 자동으로 선택했어요.</p>
              </>
            ) : (
              <>
                <label htmlFor="iam-role-select" className="text-xs font-medium text-gray-600 dark:text-gray-300">
                  차단할 역할
                </label>
                <select
                  id="iam-role-select"
                  {...register("targetNodeId")}
                  className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
                >
                  <option value="">역할을 선택하세요</option>
                  {iamRoles.map((role) => (
                    <option key={role.nodeId} value={role.nodeId} disabled={role.connectedServerCount === 0}>
                      {role.label} · {role.connectedServerCount === 0 ? "사용하는 서버 없음 · 차단해도 영향 없어요" : `서버 ${role.connectedServerCount}대가 사용`}
                    </option>
                  ))}
                </select>
                {!targetNodeId && (
                  <p className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-400">차단할 역할을 선택해 주세요.</p>
                )}
              </>
            )}
            <p className="mt-1 text-[11px] text-gray-400 dark:text-gray-500">이 실험 동안만 막아요. 설계는 바뀌지 않아요.</p>
          </div>
        )}

        <div className="text-xs font-medium text-gray-600 dark:text-gray-300">
          관찰 기간
          <div className="mt-1 grid grid-cols-3 gap-1.5">
            {OBSERVATION_PERIOD_OPTIONS.map((option) => (
              <button
                key={option.seconds}
                type="button"
                onClick={() => setObservationPeriodSec(option.seconds)}
                className={`rounded border px-2 py-1.5 text-sm font-medium ${
                  observationPeriodSec === option.seconds
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-gray-300 bg-white text-gray-600 hover:border-blue-400 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* 규칙 5: 주 버튼은 파랑 하나로 통일 — 검정 주 버튼 금지. */}
        <button
          type="submit"
          disabled={runSimulation.isPending || entryAvgRps === undefined || isIamRoleSelectionMissing}
          title={
            entryAvgRps === undefined
              ? "사용자 노드에 평균 요청 수를 먼저 입력하세요"
              : isIamRoleSelectionMissing
                ? "차단할 역할을 먼저 선택하세요"
                : undefined
          }
          className="mt-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40"
        >
          {runSimulation.isPending ? "실행 중..." : "시뮬레이션 실행"}
        </button>
      </form>

      {runSimulation.error && <p className="text-xs text-red-600 dark:text-red-400">{runSimulation.error.message}</p>}

      {result &&
        (() => {
          const meetsTarget = result.estimatedAvailabilityPercent >= result.input.targetAvailability;
          // 장애 중 처리량이 0이면 "관찰 기간 평균으로는 충족"이라는 숫자가 "장애 중에도 괜찮았다"로
          // 읽힐 수 있다 — 이땐 목표 충족 여부와 무관하게 초록(성공) 대신 주의 톤으로 보여준다.
          const duringFailureFullyDown = result.duringFailure !== null && result.duringFailure.throughputRps === 0;
          const boxTone = duringFailureFullyDown
            ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300"
            : meetsTarget
              ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
              : "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300";

          return (
            <div className="flex flex-col gap-2">
              <div className={`rounded-md border p-3 text-sm font-semibold ${boxTone}`}>
                <p>
                  추정 가용성 {formatAvailabilityPercent(result.estimatedAvailabilityPercent)}% (목표 {result.input.targetAvailability}%)
                </p>
                {result.duringFailure !== null && (
                  <p className="mt-1 text-[11px] font-normal opacity-80">
                    장애 {formatDurationSec(result.input.failureDurationSec ?? 0)} 가정 · 관찰 기간 전체 평균 기준
                  </p>
                )}
                {duringFailureFullyDown && (
                  <p className="mt-1 text-[11px] font-normal">관찰 기간 평균으로는 충족이지만, 장애 중에는 요청을 처리하지 못했어요.</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-md border border-gray-200 p-2 text-xs dark:border-gray-700 dark:text-gray-200">
                  <p className="mb-1 font-semibold text-gray-700 dark:text-gray-200">평상시</p>
                  <p>종단 지연: {formatPhaseLatency(result.baseline.endToEndLatencyMs, result.baseline.throughputRps)}</p>
                  <p>처리량: {result.baseline.throughputRps.toFixed(1)} RPS</p>
                </div>
                <div className="rounded-md border border-gray-200 p-2 text-xs dark:border-gray-700 dark:text-gray-200">
                  <p className="mb-1 font-semibold text-gray-700 dark:text-gray-200">장애 중</p>
                  {result.duringFailure ? (
                    <>
                      <p>종단 지연: {formatPhaseLatency(result.duringFailure.endToEndLatencyMs, result.duringFailure.throughputRps)}</p>
                      <p>처리량: {result.duringFailure.throughputRps.toFixed(1)} RPS</p>
                      {duringFailureFullyDown && (
                        <p className="mt-0.5 text-amber-700 dark:text-amber-400">요청을 처리하지 못해요.</p>
                      )}
                    </>
                  ) : (
                    <p className="text-gray-400 dark:text-gray-500">장애 시나리오를 선택하지 않았어요.</p>
                  )}
                </div>
              </div>

              {result.warnings.length > 0 && (
                <ul className="list-disc pl-4 text-[11px] text-gray-400 dark:text-gray-500">
                  {[...new Set(result.warnings)].map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              )}

              <p className="text-xs text-gray-600 dark:text-gray-300">월 예상 비용: {formatMonthlyCost(result.estimatedMonthlyCostUsd)}</p>

              {!result.validation.passed && (
                <p className="rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-600 dark:border-red-900 dark:bg-red-950 dark:text-red-400">
                  ⚠️ 정적 검증에서 치명적인 문제가 발견됐어요(이 실험과 별개) — 정적 검증 탭을 확인하세요.
                </p>
              )}
            </div>
          );
        })()}

      <div className="mt-2 flex flex-col gap-2 border-t border-gray-200 pt-3 dark:border-gray-700">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">
            실행 이력 <span className="font-normal text-gray-400 dark:text-gray-500">비교하거나 삭제할 기록을 고르세요</span>
          </p>
          <p className="shrink-0 text-[11px] text-gray-400 dark:text-gray-500">목표 {targetAvailability}%</p>
        </div>
        <p className="text-[11px] text-gray-400 dark:text-gray-500">최근 20개까지만 보관되고, 오래된 순으로 자동으로 지워져요.</p>
        {visibleRuns && visibleRuns.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {visibleRuns.map((run) => {
              const meetsTarget = run.estimatedAvailabilityPercent >= run.targetAvailability;
              const isSelected = selectedRunIds.includes(run.id);
              return (
                <li key={run.id}>
                  <label
                    className={`flex min-w-0 cursor-pointer items-start gap-2 rounded border px-2 py-1.5 text-xs ${
                      isSelected
                        ? "border-blue-400 bg-[#F5F7FF] dark:border-blue-500 dark:bg-blue-950/40"
                        : "border-gray-200 dark:border-gray-700"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleRunSelection(run.id)}
                      className="mt-0.5 shrink-0"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-gray-700 dark:text-gray-200">
                        {scenarioTitle(run.failureScenarioCode, failureScenariosQuery.data, run.targetNodeId, iamRoles)}
                      </span>
                      <span className="block text-[11px] text-gray-400 dark:text-gray-500">
                        {run.expectedRps} RPS · {formatRunTimestamp(run.createdAt)}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="flex items-center gap-1 text-gray-700 dark:text-gray-200">
                        {formatAvailabilityPercent(run.estimatedAvailabilityPercent)}%
                        <span className={meetsTarget ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>
                          {meetsTarget ? "✓ 충족" : "▲ 미달"}
                        </span>
                      </span>
                      <span className="font-medium text-gray-700 dark:text-gray-200">월 {formatMonthlyCost(run.estimatedMonthlyCostUsd)}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[11px] text-gray-400 dark:text-gray-500">아직 실행한 시뮬레이션이 없어요.</p>
        )}
      </div>
    </div>

    {/* 선택/삭제 바 — 스크롤과 무관하게 패널 하단에 고정. 삭제 직후엔 되돌리기 토스트로 바뀐다. */}
    {pendingDelete ? (
      <DeleteUndoToast key={pendingDelete.batchId} count={pendingDelete.ids.length} onUndo={handleUndoDelete} />
    ) : (
      selectedRunIds.length > 0 && (
        <div className="flex shrink-0 flex-col gap-2 border-t border-gray-200 p-3 text-xs dark:border-gray-700">
          <div className="flex items-center gap-2">
            <span className="font-medium text-gray-700 dark:text-gray-200">{selectedRunIds.length}개 선택됨</span>
            <span className="text-gray-400 dark:text-gray-500">{selectionSubtitle}</span>
            <button type="button" onClick={clearSelection} className="ml-1 text-gray-500 hover:underline dark:text-gray-400">
              선택 해제
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDeleteSelected}
              aria-label={`선택한 실행 기록 ${selectedRunIds.length}개 삭제`}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-[#D92D20] px-3 font-medium text-[#B42318] hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <TrashIcon />
              삭제 ({selectedRunIds.length})
            </button>
            <button
              type="button"
              disabled={selectedRunIds.length !== MAX_COMPARE_SELECTION}
              aria-disabled={selectedRunIds.length !== MAX_COMPARE_SELECTION}
              onClick={() => setIsComparing(true)}
              className={`ml-auto flex h-9 items-center rounded-lg px-3 font-medium ${
                selectedRunIds.length === MAX_COMPARE_SELECTION
                  ? "bg-[#364FC7] text-white hover:brightness-110"
                  : "cursor-not-allowed bg-[#E5E7EB] text-[#8A93A3] dark:bg-gray-700 dark:text-gray-400"
              }`}
            >
              비교하기
            </button>
          </div>
        </div>
      )
    )}
    </div>
  );
}
