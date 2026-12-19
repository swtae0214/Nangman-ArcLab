"use client";
import { createContext, useContext } from "react";

const EMPTY_RPS_BY_NODE_ID: ReadonlyMap<string, number> = new Map();

/**
 * "트래픽(RPS) 표시"가 켜져 있을 때, 노드별로 계산된 RPS를 캔버스 노드 렌더러(LeafNode)에
 * 전달한다 — node.data가 아니라 Context인 이유: 이 값은 저장되는 그래프 데이터가 아니라
 * 화면 표시 전용(토글 하나로 전체 캔버스에 켜고 끄는) 상태라서다.
 */
const TrafficRpsContext = createContext<ReadonlyMap<string, number>>(EMPTY_RPS_BY_NODE_ID);

export const TrafficRpsProvider = TrafficRpsContext.Provider;

export function useTrafficRpsByNodeId(): ReadonlyMap<string, number> {
  return useContext(TrafficRpsContext);
}
