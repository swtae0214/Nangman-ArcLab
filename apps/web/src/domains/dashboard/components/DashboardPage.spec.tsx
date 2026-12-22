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

  it("'+ 새 설계'를 눌러 이름을 입력하면 생성하고 그 설계로 이동한다", async () => {
    vi.mocked(api.listArchitectures).mockResolvedValue([buildArchitecture({ id: "1", name: "내 아키텍처" })]);
    vi.mocked(api.createArchitecture).mockResolvedValue(buildArchitecture({ id: "2", name: "새 설계" }));
    renderWithQueryClient(<DashboardPage />);
    await waitFor(() => expect(screen.getAllByText("내 아키텍처").length).toBeGreaterThan(0));

    fireEvent.click(screen.getByRole("button", { name: "+ 새 설계" }));
    fireEvent.change(screen.getByLabelText("설계 이름"), { target: { value: "새 설계" } });
    fireEvent.click(screen.getByRole("button", { name: "만들기" }));

    await waitFor(() => expect(api.createArchitecture).toHaveBeenCalledWith({ name: "새 설계", graph: { nodes: [], edges: [] } }));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/architectures/2"));
  });

  it("카드 메뉴의 삭제를 누르고 확인하면 그 설계를 지운다", async () => {
    vi.mocked(api.listArchitectures).mockResolvedValue([buildArchitecture({ id: "1", name: "내 아키텍처" })]);
    vi.mocked(api.deleteArchitecture).mockResolvedValue({ id: "1" });
    renderWithQueryClient(<DashboardPage />);
    await waitFor(() => expect(screen.getAllByText("내 아키텍처").length).toBeGreaterThan(0));

    fireEvent.click(screen.getAllByRole("button", { name: "더보기" })[0]!);
    fireEvent.click(screen.getByRole("menuitem", { name: "삭제" }));
    fireEvent.click(screen.getByRole("button", { name: "삭제" }));

    await waitFor(() => expect(api.deleteArchitecture).toHaveBeenCalledWith("1"));
  });

  it("선택 모드에서 전체 선택 후 선택 삭제를 누르면 선택된 설계를 모두 지운다", async () => {
    vi.mocked(api.listArchitectures).mockResolvedValue([
      buildArchitecture({ id: "1", name: "결제 시스템" }),
      buildArchitecture({ id: "2", name: "배송 시스템" }),
    ]);
    vi.mocked(api.deleteArchitecture).mockImplementation((id) => Promise.resolve({ id }));
    renderWithQueryClient(<DashboardPage />);
    await waitFor(() => expect(screen.getAllByText("결제 시스템").length).toBeGreaterThan(0));

    fireEvent.click(screen.getByRole("button", { name: "선택" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "전체 선택" }));
    fireEvent.click(screen.getByRole("button", { name: "삭제 (2)" }));
    fireEvent.click(screen.getByRole("button", { name: "삭제" }));

    await waitFor(() => expect(api.deleteArchitecture).toHaveBeenCalledWith("1"));
    expect(api.deleteArchitecture).toHaveBeenCalledWith("2");
    await waitFor(() => expect(screen.queryByRole("toolbar", { name: "선택 삭제" })).not.toBeInTheDocument());
  });

  it("선택 모드에서 '취소'를 누르면 선택을 비우고 선택 모드를 나간다", async () => {
    vi.mocked(api.listArchitectures).mockResolvedValue([buildArchitecture({ id: "1", name: "내 아키텍처" })]);
    renderWithQueryClient(<DashboardPage />);
    await waitFor(() => expect(screen.getAllByText("내 아키텍처").length).toBeGreaterThan(0));

    fireEvent.click(screen.getByRole("button", { name: "선택" }));
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(screen.queryByRole("toolbar", { name: "선택 삭제" })).not.toBeInTheDocument();
  });
});
