import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useScrollTilt } from "./use-scroll-tilt";

function TiltProbe({ reducedMotion, onStyle }: Readonly<{ reducedMotion: boolean; onStyle: (style: { transform: string; opacity: number }) => void }>) {
  const { ref, style } = useScrollTilt(reducedMotion);
  onStyle(style);
  return <div ref={ref} data-testid="target" />;
}

describe("useScrollTilt", () => {
  it("reducedMotion이면 항상 펴진 상태(FLAT)를 반환한다", () => {
    const styles: { transform: string; opacity: number }[] = [];
    render(<TiltProbe reducedMotion={true} onStyle={(style) => styles.push(style)} />);
    expect(styles.at(-1)).toEqual({ transform: "none", opacity: 1 });
  });

  it("reducedMotion이 아니면 스크롤에 따라 기울기가 바뀐다", async () => {
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    const styles: { transform: string; opacity: number }[] = [];
    const { getByTestId } = render(<TiltProbe reducedMotion={false} onStyle={(style) => styles.push(style)} />);

    const target = getByTestId("target");
    target.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
    window.dispatchEvent(new Event("scroll"));

    await waitFor(() => expect(styles.at(-1)?.opacity).toBeGreaterThan(0.35));
  });
});
