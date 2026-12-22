import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { renderWithQueryClient } from "@/test/render-with-query-client";
import { Header } from "./Header";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getCurrentUser: vi.fn(),
}));

describe("Header", () => {
  beforeEach(() => {
    vi.mocked(api.getCurrentUser).mockReset();
  });

  it("로그인 전이면 GitHub 로그인 CTA를 보여준다", async () => {
    vi.mocked(api.getCurrentUser).mockResolvedValue(null);
    renderWithQueryClient(<Header />);

    const link = await screen.findByRole("link", { name: "시작하기" });
    expect(link).toHaveAttribute("href", api.GITHUB_LOGIN_URL);
  });

  it("로그인 상태면 /architectures로 가는 CTA를 보여준다", async () => {
    vi.mocked(api.getCurrentUser).mockResolvedValue({ id: "1", username: "성우", email: null, avatarUrl: null });
    renderWithQueryClient(<Header />);

    await waitFor(() => expect(screen.getByRole("link", { name: "시작하기" })).toHaveAttribute("href", "/architectures"));
  });

  it("내비게이션 링크와 GitHub 아이콘 링크를 보여준다", async () => {
    vi.mocked(api.getCurrentUser).mockResolvedValue(null);
    renderWithQueryClient(<Header />);
    await screen.findByRole("link", { name: "시작하기" });

    expect(screen.getByRole("link", { name: "사용 방법" })).toHaveAttribute("href", "#how");
    expect(screen.getByRole("link", { name: "검증 규칙" })).toHaveAttribute("href", "#rules");
    expect(screen.getByRole("link", { name: "계산 기준" })).toHaveAttribute("href", "#notice");
    expect(screen.getByRole("link", { name: "GitHub" })).toBeInTheDocument();
  });

  it("스크롤하면 header에 배경/보더 클래스가 붙는다", async () => {
    vi.mocked(api.getCurrentUser).mockResolvedValue(null);
    Object.defineProperty(window, "scrollY", { value: 50, configurable: true });
    renderWithQueryClient(<Header />);
    await screen.findByRole("link", { name: "시작하기" });

    window.dispatchEvent(new Event("scroll"));

    await waitFor(() => expect(document.querySelector("header")).toHaveClass("bg-bp-bg/80"));
  });
});
