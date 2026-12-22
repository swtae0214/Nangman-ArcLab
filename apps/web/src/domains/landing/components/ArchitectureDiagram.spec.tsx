import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ArchitectureDiagram } from "./ArchitectureDiagram";

describe("ArchitectureDiagram", () => {
  it("intro variant는 reducedMotion이 아니면 요청 점을 그린다", () => {
    const { container } = render(<ArchitectureDiagram variant="intro" reducedMotion={false} idPrefix="t1" />);
    expect(container.querySelectorAll(".bp-req").length).toBeGreaterThan(0);
    expect(container.querySelector("svg")).toHaveClass("bp-dia-intro");
  });

  it("reducedMotion이면 요청 점을 그리지 않는다", () => {
    const { container } = render(<ArchitectureDiagram variant="intro" reducedMotion={true} idPrefix="t2" />);
    expect(container.querySelectorAll(".bp-req")).toHaveLength(0);
  });

  it("stage variant는 drawn=false면 요청 점을 그리지 않고, drawn=true면 그린다", () => {
    const notDrawn = render(<ArchitectureDiagram variant="stage" step={2} drawn={false} reducedMotion={false} idPrefix="t3" />);
    expect(notDrawn.container.querySelectorAll(".bp-req")).toHaveLength(0);
    expect(notDrawn.container.querySelector("svg")).not.toHaveClass("bp-drawn");

    const drawn = render(<ArchitectureDiagram variant="stage" step={2} drawn={true} reducedMotion={false} idPrefix="t4" />);
    expect(drawn.container.querySelectorAll(".bp-req").length).toBeGreaterThan(0);
    expect(drawn.container.querySelector("svg")).toHaveClass("bp-drawn");
    expect(drawn.container.querySelector("svg")).toHaveAttribute("data-step", "2");
  });

  it("가격이 있는 노드만 가격 텍스트를 그린다", () => {
    const { container } = render(<ArchitectureDiagram variant="intro" reducedMotion={true} idPrefix="t5" />);
    expect(container.querySelectorAll(".bp-price")).toHaveLength(7);
  });
});
