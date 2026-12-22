import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "@nangman/shared-types";
import { DashboardHeader } from "./DashboardHeader";
import { useCurrentUser, useLogout } from "@/lib/use-current-user";

const mockRouter = { push: vi.fn(), replace: vi.fn() };

vi.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
}));

vi.mock("@/lib/use-current-user", () => ({
  useCurrentUser: vi.fn(),
  useLogout: vi.fn(),
}));

const USER: CurrentUser = { id: "1", username: "성우", email: null, avatarUrl: null };

describe("DashboardHeader", () => {
  beforeEach(() => {
    vi.mocked(useCurrentUser).mockReturnValue({ data: USER } as ReturnType<typeof useCurrentUser>);
    vi.mocked(useLogout).mockReturnValue({ mutate: vi.fn(), isPending: false } as unknown as ReturnType<typeof useLogout>);
    mockRouter.push.mockReset();
  });

  it("로고를 누르면 홈(/)으로 간다", () => {
    render(<DashboardHeader />);
    expect(screen.getByRole("link", { name: /Bluprif/ })).toHaveAttribute("href", "/");
  });

  it("'내 설계'와 '문서' 내비게이션이 있다", () => {
    render(<DashboardHeader />);
    expect(screen.getByRole("link", { name: "내 설계" })).toHaveAttribute("href", "/architectures");
    expect(screen.getByRole("link", { name: "문서" })).toBeInTheDocument();
  });

  it("문의 버튼을 누르면 문의 모달이 열린다", () => {
    render(<DashboardHeader />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "문의" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "문의" })).toHaveAttribute("aria-expanded", "true");
  });

  it("로그인한 사용자가 있으면 사용자 메뉴를 보여준다", () => {
    render(<DashboardHeader />);
    expect(screen.getByTitle("성우")).toBeInTheDocument();
  });

  it("사용자가 없으면 사용자 메뉴 대신 빈 자리만 보여준다", () => {
    vi.mocked(useCurrentUser).mockReturnValue({ data: null } as unknown as ReturnType<typeof useCurrentUser>);
    render(<DashboardHeader />);
    expect(screen.queryByTitle("성우")).not.toBeInTheDocument();
  });

  it("문의 모달을 닫으면 '문의' 버튼으로 포커스가 돌아온다", () => {
    render(<DashboardHeader />);
    fireEvent.click(screen.getByRole("button", { name: "문의" }));
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(screen.getByRole("button", { name: "문의" })).toHaveFocus();
  });

  it("사용자 메뉴에서 로그아웃을 누르면 로그아웃하고 홈으로 이동한다", () => {
    const mutate = vi.fn((_arg, options?: { onSuccess?: () => void }) => options?.onSuccess?.());
    vi.mocked(useLogout).mockReturnValue({ mutate, isPending: false } as unknown as ReturnType<typeof useLogout>);
    render(<DashboardHeader />);
    fireEvent.click(screen.getByTitle("성우"));
    fireEvent.click(screen.getByRole("button", { name: "로그아웃" }));
    expect(mutate).toHaveBeenCalled();
    expect(mockRouter.push).toHaveBeenCalledWith("/");
  });
});
