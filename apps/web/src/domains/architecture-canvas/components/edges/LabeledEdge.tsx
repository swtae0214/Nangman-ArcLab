"use client";

import { EdgeLabelRenderer, getSmoothStepPath, useReactFlow, type EdgeProps } from "@xyflow/react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useIsReadOnly } from "../../read-only-context";
import { TRAFFIC_FLOW_STEP_SECONDS } from "../../traffic-path";
import type { FlowEdge, FlowNode } from "../../types";

// 16단계: 시안 검토 피드백 — "토글을 켜자마자 경로 전체가 한꺼번에 초록색이 돼서, 점이 지나가야
// 그 구간이 밝아지는 시안의 느낌이 안 산다"는 지적으로, 흐름이 아직 도달하지 않은 구간은 옅은
// 초록(TRAFFIC_FLOW_MUTED_COLOR)으로, 지나간/지나가는 구간만 짙은 초록(TRAFFIC_FLOW_LIT_COLOR)으로
// 구분한다.
const TRAFFIC_FLOW_MUTED_COLOR = "#86efac";
const TRAFFIC_FLOW_LIT_COLOR = "#16a34a";

/**
 * 10단계: 연결선을 항상 직각(smoothstep, borderRadius 0)으로 그리고, 그 위에 텍스트 라벨을 달 수
 * 있게 한 커스텀 엣지. BaseEdge를 안 쓴 이유: BaseEdge의 넓은 클릭 히트 영역(interaction path)은
 * 이벤트 핸들러를 못 붙이게 돼있어서, "선을 더블클릭하면 라벨 편집"을 하려면 이 히트 영역을
 * 직접 그려야 한다. 라벨이 아직 없는 선은 라벨 칩이 안 보이니, 선 자체(투명한 두꺼운 경로)를
 * 더블클릭해도 편집이 시작되게 했다.
 */
export function LabeledEdge({
  id,
  sourceX,
  sourceY,
  sourcePosition,
  targetX,
  targetY,
  targetPosition,
  markerEnd,
  style,
  label,
  data,
}: EdgeProps<FlowEdge>) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 0,
  });

  const { setEdges } = useReactFlow<FlowNode, FlowEdge>();
  const isReadOnly = useIsReadOnly();
  // 12단계: "트래픽 흐름 보기"로 강조된 선 위에서, 선을 따라 움직이는 점(패킷)으로 실제 도달 구간을
  // 체감할 수 있게 한다. 점이 따라갈 경로는 바로 아래 가시 path(edgePathId)를 그대로 재사용한다.
  const isTrafficFlow = Boolean((data as { isTrafficFlow?: boolean } | undefined)?.isTrafficFlow);
  // 16단계: 모든 강조 선의 점이 서로 안 맞는 타이밍으로 끊임없이 움직이던 걸, USER로부터 몇
  // 홉째인지(trafficFlowHopDepth)만큼 지연을 줘서 "경로를 순서대로 한 번 훑고 멈추는" 연출로
  // 바꿨다. 재생을 다시 트리거할 때는 트리거 쪽(ArchitectureEditor)이 trafficFlowPlayToken을
  // 올려준다 — 아래 effect가 그 값이 바뀔 때마다 다시 재생한다.
  //
  // SMIL의 begin="Xs"는 "이 엘리먼트가 마운트된 시점"이 아니라 "문서가 로드된 시점" 기준이라,
  // 페이지가 열린 지 한참 지난 뒤(= begin에 적은 시간이 이미 지난 뒤) 동적으로 추가된 1회성
  // (repeatCount="1") 애니메이션은 "이미 끝난 구간"으로 취급돼 아예 재생되지 않는다(이게 처음
  // 구현에서 점이 안 움직이던 원인이었다). 그래서 begin="indefinite"로 선언해두고, ref로 받은
  // SVGAnimateMotionElement에 JS에서 직접 beginElement()를 호출해 "지금 이 순간"을 시작 시점으로
  // 넘겨준다 — indefinite 반복이던 기존 구현이 "항상 재생 중"이라 이 문제를 우연히 피해간 것과
  // 같은 이유다.
  const trafficFlowHopDepth = Number((data as { trafficFlowHopDepth?: number } | undefined)?.trafficFlowHopDepth ?? 0);
  const trafficFlowPlayToken = Number((data as { trafficFlowPlayToken?: number } | undefined)?.trafficFlowPlayToken ?? 0);
  const trafficFlowDelaySeconds = trafficFlowHopDepth * TRAFFIC_FLOW_STEP_SECONDS;
  const motionRef = useRef<SVGAnimateMotionElement | null>(null);
  // 16단계: "구간을 넘어갈 때 점이 순간이동하듯 바뀐다/꼬리가 없어서 밋밋하다"는 피드백 — 선 전체가
  // 한번에 켜지는 대신, 점과 똑같은 시간(dur)만큼 걸려 점 뒤를 따라 자라나는 "꼬리"를 stroke-dashoffset
  // 애니메이션으로 그린다. pathLength={100}으로 실제 선 길이를 100%로 맞춰두면 선 길이와 상관없이
  // 같은 dasharray/dashoffset 값을 그대로 쓸 수 있다.
  const dashRef = useRef<SVGAnimateElement | null>(null);
  const [isDotVisible, setIsDotVisible] = useState(false);
  const [isEdgeLit, setIsEdgeLit] = useState(false);

  useEffect(() => {
    if (!isTrafficFlow) return;
    const startTimer = setTimeout(() => {
      setIsEdgeLit(true);
      motionRef.current?.beginElement();
      dashRef.current?.beginElement();
      setIsDotVisible(true);
    }, trafficFlowDelaySeconds * 1000);
    const endTimer = setTimeout(() => {
      setIsDotVisible(false);
      setIsEdgeLit(false);
    }, (trafficFlowDelaySeconds + TRAFFIC_FLOW_STEP_SECONDS) * 1000);
    return () => {
      clearTimeout(startTimer);
      clearTimeout(endTimer);
      setIsEdgeLit(false);
    };
  }, [isTrafficFlow, trafficFlowDelaySeconds, trafficFlowPlayToken]);
  // 14단계: IAM 권한이 없어서 실제로는 못 지나가는 구간 — 점(패킷)이 움직이는 대신, 선 가운데에
  // 고정된 ✕ 표시로 "여기서 막힌다"를 보여준다.
  const isTrafficBlocked = Boolean((data as { isTrafficBlocked?: boolean } | undefined)?.isTrafficBlocked);
  // 17단계: "선 위에 숫자 표시" 체크박스 — 예전엔 노드 아래에 RPS를 보여줬지만, "이 선이 실제로
  // 얼마나 나르는지"를 보려면 선 위가 더 직관적이라 옮겼다. 기존 사용자 라벨 칩과 겹치지 않도록
  // 라벨보다 위쪽에 띄운다.
  const trafficRpsValue = (data as { trafficRpsValue?: number } | undefined)?.trafficRpsValue;
  const edgePathId = `${id}-path`;
  const currentLabel = typeof label === "string" ? label : "";
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(currentLabel);

  const startEditing = () => {
    if (isReadOnly) return;
    setDraft(currentLabel);
    setIsEditing(true);
  };

  const commit = () => {
    setIsEditing(false);
    const trimmed = draft.trim();
    if (trimmed === currentLabel) return;
    setEdges((edges) => edges.map((edge) => (edge.id === id ? { ...edge, label: trimmed } : edge)));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.currentTarget.blur();
    } else if (event.key === "Escape") {
      setDraft(currentLabel);
      setIsEditing(false);
    }
  };

  // 16단계: 기본 선은 "트래픽 흐름 보기" 동안 항상 옅은 초록(아직 안 지나간 느낌)만 유지하고,
  // 실제로 짙어지는 "꼬리"는 아래 별도의 overlay path가 점과 같은 속도로 자라나며 그려준다.
  const edgePathStyle = isTrafficFlow ? { ...style, stroke: TRAFFIC_FLOW_MUTED_COLOR } : style;

  return (
    <>
      <path id={edgePathId} d={edgePath} fill="none" className="react-flow__edge-path" style={edgePathStyle} markerEnd={markerEnd} />
      {isTrafficFlow && (
        <>
          {/* 16단계: 점 바로 뒤로 자라나는 꼬리. pathLength={100}으로 실제 선 길이를 100으로
              정규화해두면, 선 길이와 무관하게 strokeDasharray/Offset을 0~100 값으로만 다루면 된다.
              dashoffset을 100(안 보임)→0(전체 보임)으로 점과 똑같은 dur만큼 애니메이션해서, 점이
              지나간 자리만큼만 꼬리가 드러나게 한다. 다음 구간으로 넘어가며 꺼질 때는 뚝 끊기지
              않고 옅은 초록으로 서서히 되돌아가도록 opacity에 transition을 줬다(시안의 "지나간
              자리가 서서히 옅어지는" 느낌). */}
          <path
            d={edgePath}
            fill="none"
            pathLength={100}
            stroke={TRAFFIC_FLOW_LIT_COLOR}
            strokeWidth={typeof style?.strokeWidth === "number" ? style.strokeWidth : 2.5}
            strokeDasharray={100}
            strokeDashoffset={100}
            opacity={isEdgeLit ? 1 : 0}
            style={{ transition: "opacity 0.6s ease-out" }}
          >
            <animate
              ref={dashRef}
              attributeName="stroke-dashoffset"
              from="100"
              to="0"
              begin="indefinite"
              dur={`${TRAFFIC_FLOW_STEP_SECONDS}s`}
              fill="freeze"
            />
          </path>
          {/* 점은 시안처럼 흰 배경 없는 단색 채움 원으로 바꿨다(기존엔 흰색 안+녹색 테두리의 "도넛"
              모양이라 시안의 단순한 점 느낌과 달랐다). 위 effect가 홉 지연만큼 기다렸다가
              beginElement()를 호출해 재생을 시작시키고, 한 구간을 다 지나가면 fill="freeze"로 끝
              지점에 머물러 있다가 opacity로 감춘다. 다음 구간의 점이 같은 좌표에서 바로 나타나므로,
              페이드 트랜지션 없이 즉시 전환해야 "순간이동"처럼 끊겨 보이지 않는다. */}
          <circle r={5} fill={TRAFFIC_FLOW_LIT_COLOR} opacity={isDotVisible ? 1 : 0}>
            <animateMotion ref={motionRef} begin="indefinite" dur={`${TRAFFIC_FLOW_STEP_SECONDS}s`} repeatCount="1" fill="freeze">
              <mpath href={`#${edgePathId}`} />
            </animateMotion>
          </circle>
        </>
      )}
      {isTrafficBlocked && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan"
            style={{
              position: "absolute",
              pointerEvents: "none",
              zIndex: 1000,
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            <span
              title="IAM 권한이 없어서 실제로는 여기서 막혀요"
              className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-red-600 bg-white text-[11px] font-bold text-red-600 shadow dark:bg-gray-900"
            >
              ✕
            </span>
          </div>
        </EdgeLabelRenderer>
      )}
      {trafficRpsValue !== undefined && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan"
            style={{
              position: "absolute",
              pointerEvents: "none",
              zIndex: 1000,
              // 기존 라벨 칩은 선 위(labelY)에 그대로 뜨니, RPS 숫자는 그 위쪽으로 띄워서 겹치지 않게 한다.
              transform: `translate(-50%, -100%) translate(${labelX}px, ${labelY - 6}px)`,
            }}
          >
            <span className="rounded border border-indigo-300 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 shadow-sm dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              {Math.round(trafficRpsValue)}
            </span>
          </div>
        </EdgeLabelRenderer>
      )}
      {!isReadOnly && (
        <path
          d={edgePath}
          fill="none"
          stroke="transparent"
          strokeWidth={18}
          style={{ cursor: "pointer" }}
          onDoubleClick={(event) => {
            event.stopPropagation();
            startEditing();
          }}
        />
      )}
      <EdgeLabelRenderer>
        <div
          className="nodrag nopan"
          style={{
            position: "absolute",
            pointerEvents: "all",
            // 10단계: 라벨이 그룹 박스 등 다른 요소에 깔려 안 보인다는 피드백 — 어떤 노드(리프 최대
            // 900)보다도 항상 위에 뜨도록 그 등급보다 큰 값을 고정으로 준다.
            zIndex: 1000,
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
          }}
        >
          {isEditing ? (
            <input
              autoFocus
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commit}
              onKeyDown={handleKeyDown}
              onClick={(event) => event.stopPropagation()}
              placeholder="라벨"
              className="rounded border border-blue-400 bg-white px-1.5 py-0.5 text-[11px] outline-none dark:bg-gray-800 dark:text-gray-100"
              style={{ width: `${Math.max(48, draft.length * 7 + 16)}px` }}
            />
          ) : (
            currentLabel && (
              <span
                onDoubleClick={(event) => {
                  event.stopPropagation();
                  startEditing();
                }}
                title={isReadOnly ? undefined : "더블클릭해서 라벨 수정"}
                // 10단계: 연한 회색 테두리/글씨라 안 겹쳐도 눈에 안 띈다는 피드백 — 테두리를 더 두껍고
                // 진하게, 글씨를 더 크고 굵게, 그림자를 더 뚜렷하게 바꿔 배경과의 대비를 키웠다.
                className={`rounded border-2 border-gray-500 bg-white px-2 py-1 text-xs font-semibold text-gray-900 shadow-md dark:border-gray-300 dark:bg-gray-800 dark:text-gray-100 ${
                  isReadOnly ? "" : "cursor-text"
                }`}
              >
                {currentLabel}
              </span>
            )
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
