import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { renderWithQueryClient } from "@/test/render-with-query-client";
import { LandingPage } from "./LandingPage";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getCurrentUser: vi.fn(),
  getValidationRuleCatalog: vi.fn(),
}));

describe("LandingPage", () => {
  beforeEach(() => {
    vi.mocked(api.getCurrentUser).mockReset().mockResolvedValue(null);
    vi.mocked(api.getValidationRuleCatalog).mockReset().mockResolvedValue([]);
  });

  it("모든 섹션을 한 번에 렌더한다", async () => {
    renderWithQueryClient(<LandingPage />);

    expect(await screen.findByText("요청이 몰리면 어떻게 될지 돌려 봐요")).toBeInTheDocument();
    expect(screen.getByText("AWS 구성도를 그리면", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("실제 편집기 화면이에요")).toBeInTheDocument();
    expect(screen.getByText("낭만")).toBeInTheDocument();
    expect(screen.getByText("요금은 이렇게 계산해요")).toBeInTheDocument();
    expect(screen.getByText("내 설계도 점검해 볼까요?")).toBeInTheDocument();
  });
});
