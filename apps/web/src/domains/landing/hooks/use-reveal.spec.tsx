import { render } from "@testing-library/react";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { fireIntersection } from "@/test/intersection-observer-mock";
import { useReveal } from "./use-reveal";

function RevealProbe({ onInView }: Readonly<{ onInView: (inView: boolean) => void }>) {
  const { ref, inView } = useReveal<HTMLDivElement>();
  onInView(inView);
  return <div ref={ref} data-testid="target" />;
}

describe("useReveal", () => {
  it("처음엔 inView가 false다", () => {
    const states: boolean[] = [];
    render(<RevealProbe onInView={(inView) => states.push(inView)} />);
    expect(states.at(-1)).toBe(false);
  });

  it("관찰 대상이 교차하면 inView가 true로 바뀐다", () => {
    const states: boolean[] = [];
    const { getByTestId } = render(<RevealProbe onInView={(inView) => states.push(inView)} />);
    const target = getByTestId("target");

    act(() => {
      fireIntersection(0, [{ target, isIntersecting: true }]);
    });

    expect(states.at(-1)).toBe(true);
  });

  it("교차하지 않은 엔트리는 무시한다", () => {
    const states: boolean[] = [];
    const { getByTestId } = render(<RevealProbe onInView={(inView) => states.push(inView)} />);
    const target = getByTestId("target");

    act(() => {
      fireIntersection(0, [{ target, isIntersecting: false }]);
    });

    expect(states.at(-1)).toBe(false);
  });
});
