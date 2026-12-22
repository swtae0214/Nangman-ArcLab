import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GITHUB_LOGIN_URL } from "@/lib/api";
import { StartCta } from "./StartCta";

describe("StartCta", () => {
  it("user가 없으면 GitHub 로그인 링크를 기본 라벨로 보여준다", () => {
    render(<StartCta user={null} />);
    const link = screen.getByRole("link", { name: "빈 캔버스로 시작 →" });
    expect(link).toHaveAttribute("href", GITHUB_LOGIN_URL);
  });

  it("user가 있으면 /architectures로 가는 링크를 로그인 라벨로 보여준다", () => {
    render(<StartCta user={{ id: "1", username: "성우", email: null, avatarUrl: null }} />);
    const link = screen.getByRole("link", { name: "캔버스 시작하기 →" });
    expect(link).toHaveAttribute("href", "/architectures");
  });

  it("label/loggedInLabel을 지정하면 그 문구를 쓴다", () => {
    render(<StartCta user={null} label="커스텀 라벨" />);
    expect(screen.getByRole("link", { name: "커스텀 라벨" })).toBeInTheDocument();
  });

  it("size='sm'이면 작은 크기 클래스를 적용한다", () => {
    render(<StartCta user={null} size="sm" />);
    expect(screen.getByRole("link", { name: "빈 캔버스로 시작 →" })).toHaveClass("h-[38px]");
  });
});
