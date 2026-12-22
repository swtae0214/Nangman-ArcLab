import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TUTORIAL_ARCHITECTURE_NAME, useStartTutorial } from "./use-start-tutorial";
import { buildArchitecture } from "@/test/fixtures";
import * as api from "@/lib/api";

const mockRouter = { push: vi.fn() };

vi.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
}));

vi.mock("@/lib/api", () => ({
  listArchitectures: vi.fn(),
  createArchitecture: vi.fn(),
  updateArchitecture: vi.fn(),
}));

describe("useStartTutorial", () => {
  beforeEach(() => {
    mockRouter.push.mockReset();
    vi.mocked(api.listArchitectures).mockReset();
    vi.mocked(api.createArchitecture).mockReset();
    vi.mocked(api.updateArchitecture).mockReset();
  });

  it("튜토리얼 설계가 없으면 새로 만들고 그 id로 이동한다", async () => {
    vi.mocked(api.listArchitectures).mockResolvedValue([]);
    vi.mocked(api.createArchitecture).mockResolvedValue(
      buildArchitecture({ id: "new-id", name: TUTORIAL_ARCHITECTURE_NAME }) as never,
    );

    const { result } = renderHook(() => useStartTutorial());
    await act(async () => {
      await result.current.start();
    });

    expect(api.createArchitecture).toHaveBeenCalledWith({ name: TUTORIAL_ARCHITECTURE_NAME, graph: { nodes: [], edges: [] } });
    expect(api.updateArchitecture).not.toHaveBeenCalled();
    expect(mockRouter.push).toHaveBeenCalledWith("/architectures/new-id?tutorial=1");
  });

  it("튜토리얼 설계가 이미 있으면 그래프만 비우고 그 설계로 이동한다", async () => {
    vi.mocked(api.listArchitectures).mockResolvedValue([buildArchitecture({ id: "existing-id", name: TUTORIAL_ARCHITECTURE_NAME })]);
    vi.mocked(api.updateArchitecture).mockResolvedValue(buildArchitecture({ id: "existing-id", name: TUTORIAL_ARCHITECTURE_NAME }) as never);

    const { result } = renderHook(() => useStartTutorial());
    await act(async () => {
      await result.current.start();
    });

    expect(api.updateArchitecture).toHaveBeenCalledWith("existing-id", { graph: { nodes: [], edges: [] } });
    expect(api.createArchitecture).not.toHaveBeenCalled();
    expect(mockRouter.push).toHaveBeenCalledWith("/architectures/existing-id?tutorial=1");
  });

  it("진행 중에는 isStarting이 true였다가 끝나면 false로 돌아온다", async () => {
    vi.mocked(api.listArchitectures).mockResolvedValue([]);
    vi.mocked(api.createArchitecture).mockResolvedValue(buildArchitecture({ id: "new-id", name: TUTORIAL_ARCHITECTURE_NAME }) as never);

    const { result } = renderHook(() => useStartTutorial());
    expect(result.current.isStarting).toBe(false);

    let startPromise!: Promise<void>;
    act(() => {
      startPromise = result.current.start();
    });
    expect(result.current.isStarting).toBe(true);

    await act(async () => {
      await startPromise;
    });
    await waitFor(() => expect(result.current.isStarting).toBe(false));
  });
});
