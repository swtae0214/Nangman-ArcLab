import type { ArchitectureGraph, ComponentPresetCatalogItem } from "@nangman/shared-types";
import { graphToFlow } from "../architecture-canvas/types";
import { formatMonthlyCostUsd, summarizeArchitectureCost } from "../architecture-canvas/node-cost";

export interface DesignCostSummary {
  /** "월 $X 이상" 또는(노드가 없으면) "월 —". */
  text: string;
  /** 노드를 추가하면 계산된다는 안내를 보여줘야 하는지. */
  isEmpty: boolean;
}

/**
 * 목록 화면 카드/표 한 줄에 쓰는 월 비용 — 캔버스가 쓰는 것과 같은 순수 계산 함수
 * (summarizeArchitectureCost)를 그대로 재사용한다. 시뮬레이션을 돌린 적 없는 설계는
 * rpsByNodeId 없이 계산되어 항상 하한값("이상")으로 나온다 — 하한값 원칙과 일치해서 별도
 * 표시를 더 만들지 않았다.
 */
export function summarizeDesignCost(graph: ArchitectureGraph, presets: ComponentPresetCatalogItem[]): DesignCostSummary {
  const amount = getDesignMonthlyCostUsd(graph, presets);
  if (amount === null) {
    return { text: "월 —", isEmpty: true };
  }
  return { text: `월 $${formatMonthlyCostUsd(amount)} 이상`, isEmpty: false };
}

/** "비용 높은순" 정렬에 쓰는 원시 숫자값 — 포맷된 문자열을 다시 파싱하지 않도록 따로 둔다. */
export function getDesignMonthlyCostUsd(graph: ArchitectureGraph, presets: ComponentPresetCatalogItem[]): number | null {
  const { nodes, edges } = graphToFlow(graph);
  if (nodes.length === 0) return null;
  return summarizeArchitectureCost(nodes, presets, undefined, edges).totalMonthlyCostUsd;
}
