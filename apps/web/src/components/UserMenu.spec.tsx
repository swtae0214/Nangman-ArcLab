import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "@nangman/shared-types";
import { UserMenu } from "./UserMenu";

const USER: CurrentUser = { id: "1", username: "성우", email: null, avatarUrl: null };

describe("UserMenu", () => {
  it("아바타를 누르면 메뉴가 열리고 다시 누르면 닫힌다", () => {
    render(<UserMenu user={USER} onLogout={vi.fn()} isLoggingOut={false} />);
    expect(screen.queryByText("GitHub 프로필 보기")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTitle("성우"));
    expect(screen.getByText("GitHub 프로필 보기")).toBeInTheDocument();
    fireEvent.click(screen.getByTitle("성우"));
    expect(screen.queryByText("GitHub 프로필 보기")).not.toBeInTheDocument();
  });

  it("아바타 이미지가 없으면 이름의 첫 글자를 보여준다", () => {
    render(<UserMenu user={USER} onLogout={vi.fn()} isLoggingOut={false} />);
    expect(screen.getByTitle("성우")).toHaveTextContent("성");
  });

  it("GitHub 프로필 링크는 username 기반 주소를 가리킨다", () => {
    render(<UserMenu user={USER} onLogout={vi.fn()} isLoggingOut={false} />);
    fireEvent.click(screen.getByTitle("성우"));
    expect(screen.getByRole("link", { name: "GitHub 프로필 보기" })).toHaveAttribute("href", "https://github.com/성우");
  });

  it("로그아웃을 누르면 onLogout이 호출되고 메뉴가 닫힌다", () => {
    const onLogout = vi.fn();
    render(<UserMenu user={USER} onLogout={onLogout} isLoggingOut={false} />);
    fireEvent.click(screen.getByTitle("성우"));
    fireEvent.click(screen.getByRole("button", { name: "로그아웃" }));
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("GitHub 프로필 보기")).not.toBeInTheDocument();
  });

  it("로그아웃 중이면 로그아웃 버튼이 비활성화되고 문구가 바뀐다", () => {
    render(<UserMenu user={USER} onLogout={vi.fn()} isLoggingOut />);
    fireEvent.click(screen.getByTitle("성우"));
    expect(screen.getByRole("button", { name: "로그아웃 중..." })).toBeDisabled();
  });

  it("메뉴가 열린 상태에서 바깥을 클릭하면 닫힌다", () => {
    render(<UserMenu user={USER} onLogout={vi.fn()} isLoggingOut={false} />);
    fireEvent.click(screen.getByTitle("성우"));
    expect(screen.getByText("GitHub 프로필 보기")).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByText("GitHub 프로필 보기")).not.toBeInTheDocument();
  });

  it("메뉴가 열린 상태에서 Esc를 누르면 닫힌다", () => {
    render(<UserMenu user={USER} onLogout={vi.fn()} isLoggingOut={false} />);
    fireEvent.click(screen.getByTitle("성우"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("GitHub 프로필 보기")).not.toBeInTheDocument();
  });
});
