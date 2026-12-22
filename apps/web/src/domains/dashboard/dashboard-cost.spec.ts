import type { ArchitectureGraph, ComponentPresetCatalogItem } from "@nangman/shared-types";
import { describe, expect, it } from "vitest";
import { summarizeDesignCost } from "./dashboard-cost";

const PRESETS: ComponentPresetCatalogItem[] = [
  {
    code: "ec2-t3-medium",
    componentType: "WEB_SERVER",
    displayName: "EC2 t3.medium",
    serviceRateRps: 150,
    monthlyCostUsd: 30,
    sourceNote: "",
  },
];

const EMPTY_GRAPH: ArchitectureGraph = { nodes: [], edges: [] };

describe("summarizeDesignCost", () => {
  it("노드가 없으면 '월 —'와 isEmpty: true를 돌려준다", () => {
    const result = summarizeDesignCost(EMPTY_GRAPH, PRESETS);
    expect(result).toEqual({ text: "월 —", isEmpty: true });
  });

  it("노드가 있으면 하한값 문구('월 $X 이상')로 합계를 보여준다", () => {
    const graph: ArchitectureGraph = {
      nodes: [{ id: "web1", type: "WEB_SERVER", position: { x: 0, y: 0 }, data: { label: "웹 서버", presetCode: "ec2-t3-medium" } }],
      edges: [],
    };
    const result = summarizeDesignCost(graph, PRESETS);
    expect(result).toEqual({ text: "월 $30.00 이상", isEmpty: false });
  });
});
