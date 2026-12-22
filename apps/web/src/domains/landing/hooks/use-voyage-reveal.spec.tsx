import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useVoyageReveal } from "./use-voyage-reveal";

function VoyageProbe({
  wordCount,
  reducedMotion,
  onLitCount,
}: Readonly<{ wordCount: number; reducedMotion: boolean; onLitCount: (litCount: number) => void }>) {
  const { containerRef, litCount } = useVoyageReveal(wordCount, reducedMotion);
  onLitCount(litCount);
  return <div ref={containerRef} data-testid="container" />;
}

describe("useVoyageReveal", () => {
  it("reducedMotion이면 litCount가 0에서 바뀌지 않는다", () => {
    const litCounts: number[] = [];
    render(<VoyageProbe wordCount={10} reducedMotion={true} onLitCount={(litCount) => litCounts.push(litCount)} />);
    expect(litCounts.at(-1)).toBe(0);
  });

  it("스크롤 진행률에 비례해서 밝혀진 단어 수가 늘어난다", async () => {
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    const litCounts: number[] = [];
    const { getByTestId } = render(
      <VoyageProbe wordCount={10} reducedMotion={false} onLitCount={(litCount) => litCounts.push(litCount)} />,
    );

    const container = getByTestId("container");
    container.getBoundingClientRect = () => ({ top: -160, height: 800 }) as DOMRect;
    window.dispatchEvent(new Event("scroll"));

    await waitFor(() => expect(litCounts.at(-1)).toBeGreaterThan(0));
  });
});
