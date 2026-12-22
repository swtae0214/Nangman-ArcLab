import { act, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useArchitectureCardActions } from "./use-architecture-card-actions";
import { buildArchitecture } from "@/test/fixtures";
import { renderHookWithQueryClient } from "@/test/render-with-query-client";
import * as api from "@/lib/api";

vi.mock("@/lib/api", () => ({
  shareArchitecture: vi.fn(),
  updateArchitecture: vi.fn(),
  duplicateArchitecture: vi.fn(),
}));

Object.assign(navigator, { clipboard: { writeText: vi.fn() } });

describe("useArchitectureCardActions", () => {
  beforeEach(() => {
    vi.mocked(api.shareArchitecture).mockReset();
    vi.mocked(api.updateArchitecture).mockReset();
    vi.mocked(api.duplicateArchitecture).mockReset();
    vi.mocked(navigator.clipboard.writeText).mockClear();
  });

  it("href는 설계 id 기반 캔버스 경로다", () => {
    const architecture = buildArchitecture({ id: "abc", name: "A" });
    const { result } = renderHookWithQueryClient(() => useArchitectureCardActions(architecture));
    expect(result.current.href).toBe("/architectures/abc");
  });

  it("이미 공개된 설계는 네트워크 호출 없이 기존 shareToken으로 링크를 복사한다", () => {
    const architecture = buildArchitecture({ id: "abc", name: "A", isPublic: true, shareToken: "tok123" });
    const { result } = renderHookWithQueryClient(() => useArchitectureCardActions(architecture));

    act(() => {
      result.current.handleCopyShareLink();
    });

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(`${window.location.origin}/shared/tok123`);
    expect(api.shareArchitecture).not.toHaveBeenCalled();
  });

  it("아직 공개 안 된 설계는 shareArchitecture를 호출해 공유 링크를 만든다", async () => {
    vi.mocked(api.shareArchitecture).mockResolvedValue({ shareUrl: "https://example.com/shared/new-token" } as never);
    const architecture = buildArchitecture({ id: "abc", name: "A", isPublic: false });
    const { result } = renderHookWithQueryClient(() => useArchitectureCardActions(architecture));

    act(() => {
      result.current.handleCopyShareLink();
    });

    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith("https://example.com/shared/new-token"));
    expect(api.shareArchitecture).toHaveBeenCalledWith("abc");
  });

  it("isRenaming을 켜고 끌 수 있다", () => {
    const architecture = buildArchitecture({ id: "abc", name: "A" });
    const { result } = renderHookWithQueryClient(() => useArchitectureCardActions(architecture));

    expect(result.current.isRenaming).toBe(false);
    act(() => {
      result.current.setIsRenaming(true);
    });
    expect(result.current.isRenaming).toBe(true);
  });
});
