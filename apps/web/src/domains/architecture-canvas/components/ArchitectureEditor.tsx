"use client";

import type { ArchitectureGraph } from "@nangman/shared-types";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCurrentUser } from "@/lib/use-current-user";
import { useEditorTheme } from "@/lib/use-editor-theme";
import { useArchitectureEditor } from "../hooks/useArchitectureEditor";
import { useResizableWidth } from "../hooks/useResizableWidth";
import { useValidation } from "../hooks/useValidation";
import { useRunSimulation } from "../hooks/useSimulation";
import { formatMonthlyCostUsd, type ArchitectureCostSummary } from "../node-cost";
import { computeTrafficFlowEdges, TRAFFIC_FLOW_STEP_SECONDS } from "../traffic-path";
import { SEVERITY_ICON, SEVERITY_LABEL, SEVERITY_PILL_STYLE, summarizeValidationResults } from "../validation-style";
import type { SelectedElementInfo } from "../types";
import { ArchitectureCanvas, type ArchitectureCanvasHandle } from "./ArchitectureCanvas";
import { CostPanel } from "./CostPanel";
import { EditableLabel } from "./EditableLabel";
import { ExportButton } from "./ExportButton";
import { MoreMenuButton } from "./MoreMenuButton";
import { ResizeHandle } from "./ResizeHandle";
import { SelectionDetailPanel } from "./SelectionDetailPanel";
import { ShareButton } from "./ShareButton";
import { SimulationPanel } from "./SimulationPanel";
import { TutorialOverlay } from "./TutorialOverlay";
import { ValidationResultList } from "./ValidationResultList";

const EMPTY_GRAPH: ArchitectureGraph = { nodes: [], edges: [] };
const EMPTY_EDGE_IDS: ReadonlySet<string> = new Set();
const EMPTY_EDGE_HOP_DEPTH: ReadonlyMap<string, number> = new Map();
/** 16단계: "자동 반복" 시, 한 바퀴가 끝나고 다음 바퀴가 시작되기 전까지 화면이 완전히 멈춰 있는 시간. */
const TRAFFIC_FLOW_REPLAY_GAP_MS = 500;

const RIGHT_PANEL_DEFAULT_WIDTH = 320;
const RIGHT_PANEL_MIN_WIDTH = 240;
const RIGHT_PANEL_MAX_WIDTH = 560;

const SAVE_STATUS_LABEL: Record<string, string> = {
  idle: "",
  saving: "저장 중...",
  saved: "저장됨",
  error: "저장 실패",
};

type SidePanelTab = "validation" | "cost" | "simulation";

function formatElapsed(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "방금 전";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHour = Math.floor(diffMin / 60);
  return `${diffHour}시간 전`;
}

export function ArchitectureEditor({ id }: { id: string }) {
  const router = useRouter();
  const { data: currentUser, isLoading: isLoadingUser } = useCurrentUser();
  const { query, saveStatus, hasUnsavedChanges, handleGraphChange, handleRename, saveNow } = useArchitectureEditor(id, {
    enabled: currentUser != null,
  });
  const validation = useValidation(id);
  const runSimulation = useRunSimulation(id);
  // P1: 헤더 칩·배너·그룹 요약이 전부 같은 파생 상태를 쓴다 — report.passed(= CRITICAL만 기준)를
  // 직접 읽으면 WARNING 위반이 있어도 "통과"로 보여서 목록과 모순이 생긴다.
  const validationSummary = useMemo(
    () => (validation.data ? summarizeValidationResults(validation.data.results) : null),
    [validation.data],
  );
  const [activeTab, setActiveTab] = useState<SidePanelTab>("validation");
  /**
   * 10단계: 설계할 땐 오른쪽 패널(검증/용량/시뮬레이션)을 안 쓰는 경우가 많아서 접을 수 있게 했다.
   * - "pinned": 기본값. 항상 펼쳐진 채로 캔버스 폭을 차지한다.
   * - "collapsed": 접기 버튼을 누른 뒤. 평소엔 얇은 띠만 남고, 그 띠에 마우스를 올리면 캔버스 위에
   *   떠서(레이아웃 폭은 그대로) 미리보기처럼 펼쳐진다. 다시 고정하고 싶으면 미리보기 안의 핀 버튼.
   */
  const [rightPanelMode, setRightPanelMode] = useState<"pinned" | "collapsed">("pinned");
  const { width: rightPanelWidth, handlePointerDown: handleRightPanelPointerDown } = useResizableWidth({
    initialWidth: RIGHT_PANEL_DEFAULT_WIDTH,
    minWidth: RIGHT_PANEL_MIN_WIDTH,
    maxWidth: RIGHT_PANEL_MAX_WIDTH,
    edge: "left",
  });
  const exportContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<ArchitectureCanvasHandle>(null);
  const [selectedElementInfo, setSelectedElementInfo] = useState<SelectedElementInfo | null>(null);
  const { theme, toggleTheme } = useEditorTheme();

  const handleFocusNodes = useCallback((nodeIds: string[]) => {
    canvasRef.current?.selectNodes(nodeIds);
  }, []);

  const handleCloseSelection = useCallback(() => {
    canvasRef.current?.selectNodes([]);
  }, []);

  const [experimentPrefill, setExperimentPrefill] = useState<{ failureScenarioCode: string; targetNodeId?: string } | null>(null);

  /** 18단계: IAM 노드 인스펙터의 "장애 주입"에서 들어오면, 시뮬레이션 탭이 "IAM 역할 차단" +
   *  그 역할을 미리 채워 넣는다. 선택을 유지한 채로는 우측 패널이 계속 상세 패널로 남아있어서
   *  탭이 안 보이므로, 선택도 같이 해제한다. */
  const handleGoToExperiment = useCallback((prefill?: { failureScenarioCode: string; targetNodeId?: string }) => {
    setExperimentPrefill(prefill ?? null);
    setActiveTab("simulation");
    canvasRef.current?.selectNodes([]);
  }, []);

  const handleUpdateEntryTraffic = useCallback(
    (nodeId: string, patch: { entryAvgRps?: number; entryPeakMultiplier?: number; entryAvgResponseSizeKb?: number }) => {
      canvasRef.current?.updateEntryTraffic(nodeId, patch);
    },
    [],
  );

  const handleUpdateEdgeTraffic = useCallback((edgeIds: string[], patch: { distributionWeight?: number; callsPerRequest?: number }) => {
    canvasRef.current?.updateEdgeTraffic(edgeIds, patch);
  }, []);

  const handleUpdateIamBlockedTargets = useCallback((nodeId: string, blockedTargetIds: string[]) => {
    canvasRef.current?.updateIamBlockedTargets(nodeId, blockedTargetIds);
  }, []);

  const handleUpdateUsageBasedCostSettings = useCallback(
    (
      nodeId: string,
      patch: {
        cdnCacheHitRatioPercent?: number;
        albConnectionReuse?: boolean;
        albRequestsPerConnection?: number;
        albAcceptPartialCost?: boolean;
        fargateVcpu?: number;
        fargateMemoryGb?: number;
        apiGatewayType?: "HTTP" | "REST";
        appRunnerVcpu?: number;
        appRunnerMemoryGb?: number;
        appRunnerMaxConcurrency?: number;
      },
    ) => {
      canvasRef.current?.updateUsageBasedCostSettings(nodeId, patch);
    },
    [],
  );

  const handleUpdateCapacitySettings = useCallback((nodeId: string, patch: { instanceCount?: number }) => {
    canvasRef.current?.updateCapacitySettings(nodeId, patch);
  }, []);

  const handleUpdateRedundancySettings = useCallback((nodeId: string, patch: { appRunnerMinInstanceCount?: number }) => {
    canvasRef.current?.updateRedundancySettings(nodeId, patch);
  }, []);

  const handleUpdateQueueSettings = useCallback((nodeId: string, patch: { queueConsumerThroughputRps?: number }) => {
    canvasRef.current?.updateQueueSettings(nodeId, patch);
  }, []);

  // F5: 비용 탭의 "고정 요금만 반영" 버튼 — 같은 버튼으로 껐다 켰다 할 수 있게 토글로 둔다.
  const handleToggleAlbPartialCost = useCallback(
    (nodeId: string, next: boolean) => {
      canvasRef.current?.updateUsageBasedCostSettings(nodeId, { albAcceptPartialCost: next });
    },
    [],
  );

  /**
   * 11단계(온보딩 튜토리얼): 대시보드의 "튜토리얼" 링크가 새 연습용 아키텍처를 만들고
   * ?tutorial=1로 이 화면을 열면, 오버레이가 자동으로 뜬다. router.push 직후 첫 렌더 시점엔
   * window.location이 아직 이전 경로일 수 있어서(클라이언트 사이드 전환 타이밍), 매번 최신 쿼리를
   * 안전하게 읽어주는 useSearchParams를 쓴다.
   */
  const searchParams = useSearchParams();
  const [isTutorialOpen, setIsTutorialOpen] = useState(() => searchParams.get("tutorial") === "1");
  // 튜토리얼의 조작 감지(드래그/연결 여부)가 그래프 내용을 실시간으로 봐야 해서, 변경될 때마다 따로 들고 있는다.
  const [liveGraph, setLiveGraph] = useState<ArchitectureGraph>(EMPTY_GRAPH);
  // 12단계: 트래픽 흐름 보기 — USER부터 DB까지 실제로 이어지는 구간의 엣지만 애니메이션으로 강조한다.
  const [showTrafficFlow, setShowTrafficFlow] = useState(false);
  // 16단계: "모든 선의 점이 각자 끊임없이 움직여서 정신없다"는 피드백 — 토글을 켤 때 한 번만
  // 순서대로 훑고 멈추게 바꾸되, 계속 보고 싶으면 켤 수 있는 "자동 반복" 옵션을 따로 둔다.
  const [showTrafficFlowAutoRepeat, setShowTrafficFlowAutoRepeat] = useState(false);
  // 애니메이션을 처음부터 다시 재생시키는 트리거 — 이 값이 바뀔 때마다 LabeledEdge의 점 애니메이션이
  // key가 바뀌어 다시 마운트되면서 처음부터(=각 엣지 홉 지연부터) 다시 흐른다.
  const [trafficFlowPlayToken, setTrafficFlowPlayToken] = useState(0);
  // 13단계: 트래픽(RPS) 표시 — USER의 평균 RPS가 분배·호출선을 타고 전파된 값을 노드마다 보여준다.
  const [showTrafficRps, setShowTrafficRps] = useState(false);
  // F1: 비용 보기 — 캔버스 위 라벨 표시 여부 토글. 헤더 배지·"예상 비용" 탭은 이 토글과 무관하게
  // 항상 최신 집계를 보여주므로 별도의 costSummary 상태로 ArchitectureCanvas가 올려주는 값을 받는다.
  const [showNodeCost, setShowNodeCost] = useState(false);
  const [costSummary, setCostSummary] = useState<ArchitectureCostSummary | null>(null);
  const trafficFlowEdges = useMemo(
    () => (showTrafficFlow ? computeTrafficFlowEdges(liveGraph) : null),
    [showTrafficFlow, liveGraph],
  );
  const trafficPathEdgeIds = trafficFlowEdges?.flowingEdgeIds ?? EMPTY_EDGE_IDS;
  const trafficFlowBlockedEdgeIds = trafficFlowEdges?.blockedEdgeIds ?? EMPTY_EDGE_IDS;
  // 15단계: IAM 노드를 선택했을 때, "트래픽 흐름 보기" 토글과 무관하게 이 역할이 영향을 주는
  // 대상으로 가는 선들을 임시로 강조한다(허용=초록, 차단=빨강). 저장되는 값이 아니라 선택 중일
  // 때만 보이는 화면 표시 전용이라 그래프에는 아무것도 추가하지 않는다.
  const iamSelectionEdgeIds = useMemo(() => {
    if (selectedElementInfo?.type !== "IAM" || !selectedElementInfo.iamRoleInfo) {
      return { allowed: EMPTY_EDGE_IDS, blocked: EMPTY_EDGE_IDS };
    }
    const allowed = new Set<string>();
    const blocked = new Set<string>();
    for (const target of selectedElementInfo.iamRoleInfo.targets) {
      for (const edgeId of target.edgeIds) (target.blocked ? blocked : allowed).add(edgeId);
    }
    return { allowed, blocked };
  }, [selectedElementInfo]);
  const highlightedEdgeIds = useMemo(
    () => (iamSelectionEdgeIds.allowed.size > 0 ? new Set([...trafficPathEdgeIds, ...iamSelectionEdgeIds.allowed]) : trafficPathEdgeIds),
    [trafficPathEdgeIds, iamSelectionEdgeIds],
  );
  const blockedEdgeIds = useMemo(
    () =>
      iamSelectionEdgeIds.blocked.size > 0 ? new Set([...trafficFlowBlockedEdgeIds, ...iamSelectionEdgeIds.blocked]) : trafficFlowBlockedEdgeIds,
    [trafficFlowBlockedEdgeIds, iamSelectionEdgeIds],
  );
  const edgeHopDepthById = trafficFlowEdges?.edgeHopDepthById ?? EMPTY_EDGE_HOP_DEPTH;
  const nodeHopDepthById = trafficFlowEdges?.nodeHopDepthById ?? EMPTY_EDGE_HOP_DEPTH;
  const maxTrafficFlowHopDepth = useMemo(() => {
    if (edgeHopDepthById.size === 0) return 0;
    return Math.max(...edgeHopDepthById.values());
  }, [edgeHopDepthById]);
  // 16단계: 토글을 끄려 있다가 켤 때만 한 번 재생을 트리거한다(그래프를 편집하는 중에는 다시
  // 재생하지 않아야 "정신없다"는 피드백이 또 재발하지 않는다).
  const wasTrafficFlowShownRef = useRef(false);
  useEffect(() => {
    if (showTrafficFlow && !wasTrafficFlowShownRef.current) {
      setTrafficFlowPlayToken((token) => token + 1);
    }
    wasTrafficFlowShownRef.current = showTrafficFlow;
  }, [showTrafficFlow]);
  // 16단계: "자동 반복"이 켜져 있으면, 한 바퀴(모든 홉 + 마지막 점이 사라지는 시간)가 끝난 뒤
  // 다음 재생을 예약한다. 토글을 끄거나 자동 반복을 끄면 예약된 다음 재생만 취소되고, 이미
  // 재생 중인 바퀴는 자연스럽게 끝까지 흐른다.
  useEffect(() => {
    if (!showTrafficFlow || !showTrafficFlowAutoRepeat) return;
    const cycleDurationMs = (maxTrafficFlowHopDepth + 1) * TRAFFIC_FLOW_STEP_SECONDS * 1000 + 300 + TRAFFIC_FLOW_REPLAY_GAP_MS;
    const timer = setTimeout(() => setTrafficFlowPlayToken((token) => token + 1), cycleDurationMs);
    return () => clearTimeout(timer);
  }, [showTrafficFlow, showTrafficFlowAutoRepeat, maxTrafficFlowHopDepth, trafficFlowPlayToken]);
  // F8(A3): 트래픽 입력(RPS)은 사용자(USER) 노드에만 있는 단일 출처라, 시뮬레이션 탭은 이 값을
  // 읽기 전용으로 받아쓰고 "사용자 노드에서 수정" 링크만 제공한다(자체 RPS 입력 필드 없음).
  const entryUserNode = useMemo(() => liveGraph.nodes.find((node) => node.type === "USER"), [liveGraph.nodes]);
  // V8: 정적 검증 패널이 "문제/방향"·"확인한 것/결과" 문구에 노드 이름을 끼워 넣을 때 쓰는 조회표.
  const nodeLabelsById = useMemo(() => new Map(liveGraph.nodes.map((node) => [node.id, node.data.label])), [liveGraph.nodes]);
  const handleGraphChangeWithTutorial = useCallback(
    (graph: ArchitectureGraph) => {
      handleGraphChange(graph);
      setLiveGraph(graph);
    },
    [handleGraphChange],
  );

  const problemNodeIds = useMemo(() => {
    const ids = new Set<string>();
    const reports = [validation.data, runSimulation.data?.validation];
    for (const report of reports) {
      for (const result of report?.results ?? []) {
        if (!result.passed) {
          for (const nodeId of result.detail.nodeIds ?? []) ids.add(nodeId);
        }
      }
    }
    return ids;
  }, [validation.data, runSimulation.data]);

  // 깃헙 로그인이 필수인 화면이라, 로그인 안 된 게 확인되면 마케팅 홈으로 돌려보낸다.
  useEffect(() => {
    if (!isLoadingUser && currentUser === null) {
      router.replace("/");
    }
  }, [isLoadingUser, currentUser, router]);

  const themeClassName = theme === "dark" ? "dark" : "";
  const headerStatusText = [
    SAVE_STATUS_LABEL[saveStatus],
    validation.submittedAt > 0 ? `${formatElapsed(validation.submittedAt)} 검증` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const tabBar = (
    <div className="flex flex-1 items-center text-xs">
      {/* P4: 기본 :focus 테두리는 클릭 후에도 남아서 "까만 사각형이 안 없어진다"는 피드백을 받았다
          — 키보드로 탭 이동할 때(:focus-visible)만 테두리가 보이게 한다. */}
      {/* 2026-12-13: 탭 3개 모두 선택 안 됐을 땐 회색, 선택되면 파란색으로 통일(이전엔 "예상 비용"만
          항상 파란색이었는데, 다른 두 탭과 같은 선택/비선택 규칙을 따르도록 바꿨다). */}
      <button
        type="button"
        onClick={() => setActiveTab("validation")}
        className={`flex-1 px-2 py-2 font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
          activeTab === "validation"
            ? "border-b-2 border-blue-500 text-black dark:border-blue-400 dark:text-gray-100"
            : "text-gray-400 dark:text-gray-500"
        }`}
      >
        정적 검증
      </button>
      <button
        type="button"
        onClick={() => setActiveTab("cost")}
        className={`flex-1 px-2 py-2 font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
          activeTab === "cost"
            ? "border-b-2 border-blue-500 text-black dark:border-blue-400 dark:text-gray-100"
            : "text-gray-400 dark:text-gray-500"
        }`}
      >
        예상 비용
      </button>
      <button
        type="button"
        onClick={() => setActiveTab("simulation")}
        className={`flex-1 px-2 py-2 font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
          activeTab === "simulation"
            ? "border-b-2 border-blue-500 text-black dark:border-blue-400 dark:text-gray-100"
            : "text-gray-400 dark:text-gray-500"
        }`}
      >
        시뮬레이션
      </button>
    </div>
  );

  const tabContent = (
    <div className="min-h-0 flex-1">
      {activeTab === "validation" &&
        (validation.data ? (
          <ValidationResultList
            report={validation.data}
            checkedAt={validation.submittedAt}
            onFocusNodes={handleFocusNodes}
            onGoToExperiment={handleGoToExperiment}
            nodeLabelsById={nodeLabelsById}
          />
        ) : (
          <p className="p-3 text-xs text-gray-400 dark:text-gray-500">
            {validation.isPending ? "검증 중..." : '상단의 "검증 실행"을 눌러 정적 검증을 실행하세요.'}
          </p>
        ))}
      {activeTab === "cost" && (
        <CostPanel summary={costSummary} onFocusNodes={handleFocusNodes} onToggleAlbPartialCost={handleToggleAlbPartialCost} />
      )}
      {activeTab === "simulation" && (
        <SimulationPanel
          architectureId={id}
          graph={liveGraph}
          entryAvgRps={entryUserNode?.data.entryAvgRps}
          entryUserNodeId={entryUserNode?.id}
          initialPrefill={experimentPrefill}
          onFocusNodes={handleFocusNodes}
        />
      )}
    </div>
  );

  // 요소를 하나 선택하면(엣지 선택 없이) 우측 패널 전체가 그 요소의 상세 보기로 바뀐다 — 선택을
  // 풀면(SelectionDetailPanel의 × 버튼) 다시 평소의 탭(정적 검증/예상 비용/시뮬레이션)으로 돌아온다.
  const rightPanelBody = selectedElementInfo ? (
    <SelectionDetailPanel
      architectureId={id}
      graph={liveGraph}
      elementInfo={selectedElementInfo}
      report={validation.data}
      onFocusNodes={handleFocusNodes}
      onClose={handleCloseSelection}
      onGoToExperiment={handleGoToExperiment}
      onUpdateEntryTraffic={handleUpdateEntryTraffic}
      onUpdateEdgeTraffic={handleUpdateEdgeTraffic}
      onUpdateIamBlockedTargets={handleUpdateIamBlockedTargets}
      onUpdateUsageBasedCostSettings={handleUpdateUsageBasedCostSettings}
      onUpdateCapacitySettings={handleUpdateCapacitySettings}
      onUpdateRedundancySettings={handleUpdateRedundancySettings}
      onUpdateQueueSettings={handleUpdateQueueSettings}
    />
  ) : (
    tabContent
  );

  if (isLoadingUser || !currentUser || query.isLoading) {
    return (
      <div className={themeClassName}>
        <div className="p-8 dark:bg-gray-900 dark:text-gray-100">불러오는 중...</div>
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className={themeClassName}>
        <div className="p-8 dark:bg-gray-900">
          <p className="text-red-600 dark:text-red-400">{query.error?.message ?? "아키텍처를 불러오지 못했습니다."}</p>
          <Link href="/architectures" className="mt-2 inline-block text-sm text-blue-600 hover:underline dark:text-blue-400">
            ← 목록으로
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex h-screen flex-col bg-white dark:bg-gray-900 ${themeClassName}`}>
      <header className="flex items-center justify-between border-b border-gray-200 px-4 py-2 dark:border-gray-700">
        <div className="flex items-center gap-3">
          <Link
            href="/architectures"
            // 12단계: 이 링크는 Next.js가 페이지를 다시 안 불러오고 화면만 바꾸는 클라이언트 사이드
            // 이동이라, 브라우저의 beforeunload가 아예 안 터진다 — 저장 안 된 변경사항이 있을 때만
            // 직접 확인창을 띄우고, 취소하면 이동 자체를 막는다.
            onClick={(event) => {
              if (!hasUnsavedChanges) return;
              const shouldLeave = window.confirm("저장되지 않은 변경사항이 있어요. 그래도 나가시겠어요?");
              if (!shouldLeave) {
                event.preventDefault();
                return;
              }
              saveNow();
            }}
            className="text-sm text-blue-600 hover:underline dark:text-blue-400"
          >
            ← 목록
          </Link>
          <div>
            <h1 className="flex items-center gap-2">
              <EditableLabel
                value={query.data.name}
                onChange={handleRename}
                className="text-sm font-semibold dark:text-gray-100"
                inputClassName="text-sm font-semibold dark:bg-gray-800 dark:text-gray-100"
              />
              {validationSummary && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                    validationSummary.worstSeverity
                      ? SEVERITY_PILL_STYLE[validationSummary.worstSeverity]
                      : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                  }`}
                >
                  {validationSummary.worstSeverity
                    ? `${SEVERITY_ICON[validationSummary.worstSeverity]} ${SEVERITY_LABEL[validationSummary.worstSeverity]} ${validationSummary.violatedCount}`
                    : "✓ 통과"}
                </span>
              )}
              {costSummary && costSummary.lines.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab("cost")}
                  title={
                    costSummary.isLowerBound
                      ? `일부 노드(${costSummary.lines.length - costSummary.resolvedCount}개)는 아직 가격이 반영되지 않았어요 — 눌러서 자세히 보기`
                      : "눌러서 비용 탭 열기"
                  }
                  className="flex items-center gap-1 rounded bg-gray-50 px-1.5 py-0.5 text-[11px] font-medium text-gray-600 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                >
                  🗄 월 {costSummary.isLowerBound ? "최소 " : ""}${formatMonthlyCostUsd(costSummary.totalMonthlyCostUsd)}
                  {costSummary.isLowerBound && ` · ${costSummary.resolvedCount}/${costSummary.lines.length} 반영`}
                </button>
              )}
            </h1>
            {headerStatusText && <p className="text-xs text-gray-400 dark:text-gray-500">{headerStatusText}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ShareButton architectureId={id} isPublic={query.data.isPublic} shareToken={query.data.shareToken} />
          <ExportButton targetRef={exportContainerRef} fileName={query.data.name} />
          <MoreMenuButton onSave={saveNow} canSave={hasUnsavedChanges} isSaving={saveStatus === "saving"} theme={theme} onToggleTheme={toggleTheme} />
          <button
            type="button"
            onClick={() => {
              setActiveTab("validation");
              validation.mutate();
            }}
            disabled={validation.isPending}
            // 튜토리얼 오버레이가 이 버튼을 하이라이트할 때 찾는 식별자.
            data-tutorial-id="validate-button"
            className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40"
          >
            ▶ {validation.isPending ? "검증 중..." : "검증 실행"}
          </button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">
          <ArchitectureCanvas
            ref={canvasRef}
            initialGraph={query.data.graph}
            onGraphChange={handleGraphChangeWithTutorial}
            problemNodeIds={problemNodeIds}
            exportContainerRef={exportContainerRef}
            colorMode={theme}
            highlightedEdgeIds={highlightedEdgeIds}
            blockedEdgeIds={blockedEdgeIds}
            edgeHopDepthById={edgeHopDepthById}
            nodeHopDepthById={nodeHopDepthById}
            trafficFlowPlayToken={trafficFlowPlayToken}
            showTrafficFlow={showTrafficFlow}
            onToggleTrafficFlow={() => setShowTrafficFlow((prev) => !prev)}
            showTrafficFlowAutoRepeat={showTrafficFlowAutoRepeat}
            onToggleTrafficFlowAutoRepeat={() => setShowTrafficFlowAutoRepeat((prev) => !prev)}
            showTrafficRps={showTrafficRps}
            onToggleTrafficRps={() => setShowTrafficRps((prev) => !prev)}
            showNodeCost={showNodeCost}
            onToggleNodeCost={() => setShowNodeCost((prev) => !prev)}
            onCostSummaryChange={setCostSummary}
            onSelectedElementChange={setSelectedElementInfo}
          />
        </div>
        {rightPanelMode === "collapsed" ? (
          // 10단계: 레이어 패널이 고정돼 있을 때 이 패널을 호버로 펼치면, 캔버스 위에 떠서 레이어
          // 패널과 어색하게 겹치거나 그 일부가 가려 보이던 문제가 있었다 — 캔버스 위로 "뜨는" 대신
          // 실제 레이아웃 폭을 늘려서 레이어 패널 바로 옆에 자연스럽게 나타나도록 바꿨다. 평소엔 얇은
          // 손잡이(20px)만 차지하고, 호버하면 그 옆 칸이 0→320px로 넓어지며(overflow-hidden으로
          // 가려뒀던 내용이 점점 드러나는 방식) 캔버스가 그만큼 잠깐 좁아진다.
          <div className="group flex h-full shrink-0">
            <div className="flex h-full w-5 shrink-0 flex-col items-center border-l border-gray-200 bg-white pt-3 dark:border-gray-700 dark:bg-gray-900">
              <span className="text-base text-gray-400 dark:text-gray-500">‹</span>
            </div>
            <div className="flex h-full w-0 shrink-0 flex-col overflow-hidden transition-[width] duration-200 ease-out delay-150 group-hover:w-80 group-hover:delay-0">
              <div className="flex h-full w-80 shrink-0 flex-col border-l border-gray-200 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-900">
                <div className="flex items-center border-b border-gray-200 dark:border-gray-700">
                  {tabBar}
                  <button
                    type="button"
                    onClick={() => setRightPanelMode("pinned")}
                    title="패널 고정하기"
                    aria-label="패널 고정하기"
                    className="m-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white text-base text-gray-500 shadow-sm hover:border-blue-400 hover:text-blue-600 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-blue-400 dark:hover:text-blue-400"
                  >
                    📌
                  </button>
                </div>
                {rightPanelBody}
              </div>
            </div>
          </div>
        ) : (
          // 고정된 상태일 땐 z-30을 줘서, 왼쪽에 접혀 있는 레이어 패널의 호버 미리보기(z-20)가 이 패널 위를 덮지 못하게 한다.
          <aside
            className="relative z-30 flex shrink-0 flex-col border-l border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900"
            style={{ width: rightPanelWidth }}
          >
            <ResizeHandle edge="left" onPointerDown={handleRightPanelPointerDown} />
            <div className="flex items-center border-b border-gray-200 dark:border-gray-700">
              {tabBar}
              <button
                type="button"
                onClick={() => setRightPanelMode("collapsed")}
                title="패널 접기"
                aria-label="패널 접기"
                className="m-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white text-base text-gray-500 shadow-sm hover:border-blue-400 hover:text-blue-600 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-blue-400 dark:hover:text-blue-400"
              >
                ›
              </button>
            </div>
            {rightPanelBody}
          </aside>
        )}
      </div>
      {isTutorialOpen && (
        <TutorialOverlay
          graph={liveGraph}
          hasValidated={validation.data != null}
          onClose={() => setIsTutorialOpen(false)}
        />
      )}
    </div>
  );
}
