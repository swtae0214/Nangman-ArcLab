import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "@nangman/shared-types";
import { DashboardPage } from "./DashboardPage";
import { buildArchitecture } from "@/test/fixtures";
import { renderWithQueryClient } from "@/test/render-with-query-client";
import * as api from "@/lib/api";

const mockRouter = { push: vi.fn(), replace: vi.fn() };

vi.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
}));

vi.mock("@/lib/api", () => ({
  getCurrentUser: vi.fn(),
  listArchitectures: vi.fn(),
  getComponentPresets: vi.fn(),
  createArchitecture: vi.fn(),
  deleteArchitecture: vi.fn(),
  duplicateArchitecture: vi.fn(),
  updateArchitecture: vi.fn(),
  shareArchitecture: vi.fn(),
  logout: vi.fn(),
}));

const USER: CurrentUser = { id: "u1", username: "성우", email: null, avatarUrl: null };

describe("DashboardPage", () => {
  beforeEach(() => {
    vi.mocked(api.getCurrentUser).mockResolvedValue(USER);
    vi.mocked(api.getComponentPresets).mockResolvedValue([]);
    mockRouter.push.mockReset();
    mockRouter.replace.mockReset();
  });

  it("로그인 확인 중에는 '불러오는 중...'만 보여준다", () => {
    vi.mocked(api.getCurrentUser).mockReturnValue(new Promise(() => {}));
    vi.mocked(api.listArchitectures).mockResolvedValue([]);
    renderWithQueryClient(<DashboardPage />);
    expect(screen.getByText("불러오는 중...")).toBeInTheDocument();
  });

  it("로그인이 안 돼 있으면 홈으로 리다이렉트한다", async () => {
    vi.mocked(api.getCurrentUser).mockResolvedValue(null);
    vi.mocked(api.listArchitectures).mockResolvedValue([]);
    renderWithQueryClient(<DashboardPage />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/"));
  });

  it("설계가 하나도 없으면 빈 상태 화면을 보여준다", async () => {
    vi.mocked(api.listArchitectures).mockResolvedValue([]);
    renderWithQueryClient(<DashboardPage />);
    await waitFor(() => expect(screen.getByText("첫 설계를 만들어 볼까요?")).toBeInTheDocument());
  });

  it("설계가 있으면 제목과 목록을 보여준다", async () => {
    vi.mocked(api.listArchitectures).mockResolvedValue([buildArchitecture({ id: "1", name: "내 아키텍처" })]);
    renderWithQueryClient(<DashboardPage />);
    await waitFor(() => expect(screen.getAllByText("내 아키텍처").length).toBeGreaterThan(0));
    expect(screen.getByRole("heading", { name: "내 설계" })).toBeInTheDocument();
  });

  it("'선택'을 누르면 선택 모드로 바뀌어 하단 도구줄이 나타난다", async () => {
    vi.mocked(api.listArchitectures).mockResolvedValue([buildArchitecture({ id: "1", name: "내 아키텍처" })]);
    renderWithQueryClient(<DashboardPage />);
    await waitFor(() => expect(screen.getAllByText("내 아키텍처").length).toBeGreaterThan(0));

    expect(screen.queryByRole("toolbar", { name: "선택 삭제" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "선택" }));
    expect(screen.getByRole("toolbar", { name: "선택 삭제" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "선택 중" })).toBeInTheDocument();
  });

  it("검색어를 입력하면 조건에 안 맞는 설계는 숨긴다", async () => {
    vi.mocked(api.listArchitectures).mockResolvedValue([
      buildArchitecture({ id: "1", name: "결제 시스템" }),
      buildArchitecture({ id: "2", name: "배송 시스템" }),
    ]);
    renderWithQueryClient(<DashboardPage />);
    await waitFor(() => expect(screen.getAllByText("결제 시스템").length).toBeGreaterThan(0));

    fireEvent.change(screen.getByPlaceholderText("설계 검색..."), { target: { value: "결제" } });
    expect(screen.getAllByText("결제 시스템").length).toBeGreaterThan(0);
    expect(screen.queryByText("배송 시스템")).not.toBeInTheDocument();
  });

  it("표 보기로 바꾸면 표 형태로 보여준다", async () => {
    vi.mocked(api.listArchitectures).mockResolvedValue([buildArchitecture({ id: "1", name: "내 아키텍처" })]);
    renderWithQueryClient(<DashboardPage />);
    await waitFor(() => expect(screen.getAllByText("내 아키텍처").length).toBeGreaterThan(0));

    fireEvent.click(screen.getByRole("button", { name: "표" }));
    expect(screen.getByRole("table", { name: "내 설계 목록" })).toBeInTheDocument();
  });
});
