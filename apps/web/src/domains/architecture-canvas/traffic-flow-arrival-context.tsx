"use client";

import { createContext, useContext } from "react";

export interface TrafficFlowArrivalInfo {
  /** 노드 id → 시작점(USER 등)으로부터 몇 홉째인지. 흐름 경로 위에 없는 노드는 키가 없다. */
  nodeHopDepthById: ReadonlyMap<string, number>;
  /** 이 값이 바뀔 때마다 LeafNode가 자기 차례에 테두리를 다시 반짝인다(재생을 다시 트리거). */
  playToken: number;
}

const EMPTY_ARRIVAL_INFO: TrafficFlowArrivalInfo = { nodeHopDepthById: new Map(), playToken: 0 };

/**
 * 16단계: "트래픽 흐름 보기"의 점이 노드에 도착하는 순간, 그 노드 테두리가 잠깐 반짝이게 한다
 * (시안 검토 피드백 — 점만 지나가고 노드는 아무 반응이 없어서 허전하다는 지적). traffic-rps-context와
 * 같은 이유로 node.data가 아니라 Context로 흘려보낸다 — 저장되는 값이 아니라 화면 표시 전용이다.
 */
const TrafficFlowArrivalContext = createContext<TrafficFlowArrivalInfo>(EMPTY_ARRIVAL_INFO);

export const TrafficFlowArrivalProvider = TrafficFlowArrivalContext.Provider;

export function useTrafficFlowArrivalInfo(): TrafficFlowArrivalInfo {
  return useContext(TrafficFlowArrivalContext);
}
