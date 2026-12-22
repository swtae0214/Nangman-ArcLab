import { render, waitFor } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireIntersection } from "@/test/intersection-observer-mock";
import { useScrollyStep } from "./use-scrolly-step";

function StepProbe({ onState }: Readonly<{ onState: (state: { step: number; drawn: boolean }) => void }>) {
  const { gridRef, stageRef, stepHeadingRefs, step, drawn } = useScrollyStep(3);
  onState({ step, drawn });
  return (
    <div ref={gridRef} data-testid="grid">
      <div ref={stageRef} data-testid="stage" />
      {[0, 1, 2].map((index) => (
        <h3
          key={index}
          ref={(el) => {
            stepHeadingRefs.current[index] = el;
          }}
          data-testid={`heading-${index}`}
        />
      ))}
    </div>
  );
}

describe("useScrollyStep", () => {
  beforeEach(() => {
    // 기본 jsdom getBoundingClientRect는 전부 0이라, 별도 지정이 없는 테스트에서는 그리드가
    // "화면 한참 아래"에 있는 것으로 가정해 pickStep이 그냥 아무것도 안 하고 빠지게 만든다.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 100000, bottom: 100000 } as DOMRect);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("처음엔 0번째 단계이고 drawn은 false다", () => {
    const states: { step: number; drawn: boolean }[] = [];
    render(<StepProbe onState={(state) => states.push(state)} />);
    expect(states.at(-1)).toEqual({ step: 0, drawn: false });
  });

  it("무대가 화면에 들어오면 drawn이 true가 된다", () => {
    const states: { step: number; drawn: boolean }[] = [];
    const { getByTestId } = render(<StepProbe onState={(state) => states.push(state)} />);
    const stage = getByTestId("stage");

    act(() => {
      fireIntersection(0, [{ target: stage, isIntersecting: true }]);
    });

    expect(states.at(-1)?.drawn).toBe(true);
  });

  it("스크롤하면 임계선을 넘은 마지막 heading의 단계를 고른다", async () => {
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    Object.defineProperty(window, "innerWidth", { value: 1280, configurable: true });

    const states: { step: number; drawn: boolean }[] = [];
    const { getByTestId } = render(<StepProbe onState={(state) => states.push(state)} />);

    getByTestId("grid").getBoundingClientRect = () => ({ top: 0, bottom: 2000 }) as DOMRect;
    getByTestId("heading-0").getBoundingClientRect = () => ({ top: 0, bottom: 10 }) as DOMRect;
    getByTestId("heading-1").getBoundingClientRect = () => ({ top: 100, bottom: 110 }) as DOMRect;
    getByTestId("heading-2").getBoundingClientRect = () => ({ top: 900, bottom: 910 }) as DOMRect;

    window.dispatchEvent(new Event("scroll"));

    await waitFor(() => expect(states.at(-1)?.step).toBe(1));
  });

  it("그리드가 화면 밖에 있으면 다시 계산하지 않는다", () => {
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });

    const states: { step: number; drawn: boolean }[] = [];
    const { getByTestId } = render(<StepProbe onState={(state) => states.push(state)} />);

    getByTestId("grid").getBoundingClientRect = () => ({ top: 5000, bottom: 6000 }) as DOMRect;

    window.dispatchEvent(new Event("resize"));

    expect(states.at(-1)?.step).toBe(0);
  });
});
