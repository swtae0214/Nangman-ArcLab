import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ArchitectureGraph } from "@nangman/shared-types";
import { ArchitecturePreview } from "./ArchitecturePreview";

describe("ArchitecturePreview", () => {
  it("노드가 없으면 '빈 캔버스' 문구를 보여준다", () => {
    const { getByText } = render(<ArchitecturePreview graph={{ nodes: [], edges: [] }} />);
    expect(getByText("빈 캔버스")).toBeInTheDocument();
  });

  it("그룹 노드와 리프 노드, 연결선을 SVG로 그린다", () => {
    const graph: ArchitectureGraph = {
      nodes: [
        { id: "vpc", type: "VPC", position: { x: 0, y: 0 }, width: 300, height: 200, data: { label: "VPC" } },
        { id: "web1", type: "WEB_SERVER", position: { x: 20, y: 20 }, parentId: "vpc", data: { label: "웹 서버" } },
        { id: "db1", type: "DB_PRIMARY", position: { x: 150, y: 20 }, parentId: "vpc", data: { label: "DB" } },
      ],
      edges: [{ id: "e1", source: "web1", target: "db1" }],
    };
    const { container } = render(<ArchitecturePreview graph={graph} />);
    expect(container.querySelector("svg")).toBeInTheDocument();
    expect(container.querySelectorAll("rect")).toHaveLength(3);
    expect(container.querySelectorAll("line")).toHaveLength(1);
  });

  it("연결선의 양 끝 노드가 없으면 그 선은 그리지 않는다", () => {
    const graph: ArchitectureGraph = {
      nodes: [{ id: "web1", type: "WEB_SERVER", position: { x: 0, y: 0 }, data: { label: "웹 서버" } }],
      edges: [{ id: "e1", source: "web1", target: "missing" }],
    };
    const { container } = render(<ArchitecturePreview graph={graph} />);
    expect(container.querySelectorAll("line")).toHaveLength(0);
  });
});
