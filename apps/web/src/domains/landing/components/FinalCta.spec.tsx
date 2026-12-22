import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GITHUB_LOGIN_URL } from "@/lib/api";
import { FinalCta } from "./FinalCta";

describe("FinalCta", () => {
  it("로그인 전이면 GitHub 로그인 CTA를 보여준다", () => {
    render(<FinalCta user={null} />);
    expect(screen.getByText("내 설계도 점검해 볼까요?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "빈 캔버스로 시작 →" })).toHaveAttribute("href", GITHUB_LOGIN_URL);
  });

  it("로그인 상태면 캔버스로 이동하는 CTA를 보여준다", () => {
    render(<FinalCta user={{ id: "1", username: "성우", email: null, avatarUrl: null }} />);
    expect(screen.getByRole("link", { name: "캔버스 시작하기 →" })).toHaveAttribute("href", "/architectures");
  });
});
