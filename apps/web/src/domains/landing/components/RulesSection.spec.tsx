import type { ValidationRuleCatalogItem } from "@nangman/shared-types";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { renderWithQueryClient } from "@/test/render-with-query-client";
import { RulesSection } from "./RulesSection";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getValidationRuleCatalog: vi.fn(),
}));

const RULES: ValidationRuleCatalogItem[] = [
  {
    code: "R1",
    name: "DB Multi-AZ 미설정",
    description: "DB가 Multi-AZ로 설정되어 있지 않아요.",
    severity: "CRITICAL",
    sourceCitation: "AWS Well-Architected",
    category: "RELIABILITY",
  },
  {
    code: "R2",
    name: "WAF 미연결",
    description: "CloudFront에 WAF가 연결되어 있지 않아요.",
    severity: "WARNING",
    sourceCitation: "AWS Well-Architected",
    category: "SECURITY",
  },
  {
    code: "R3",
    name: "캐시 미사용",
    description: "읽기 트래픽에 캐시를 쓰지 않고 있어요.",
    severity: "INFO",
    sourceCitation: "AWS Well-Architected",
    category: "PERFORMANCE",
  },
];

describe("RulesSection", () => {
  beforeEach(() => {
    vi.mocked(api.getValidationRuleCatalog).mockReset();
  });

  it("규칙 목록을 심각도별로 묶어서 보여준다", async () => {
    vi.mocked(api.getValidationRuleCatalog).mockResolvedValue(RULES);
    renderWithQueryClient(<RulesSection />);

    expect(await screen.findByText("DB Multi-AZ 미설정")).toBeInTheDocument();
    expect(screen.getByText("WAF 미연결")).toBeInTheDocument();
    expect(screen.getByText("캐시 미사용")).toBeInTheDocument();
  });

  it("심각도 필터를 누르면 해당 심각도의 규칙만 보여준다", async () => {
    vi.mocked(api.getValidationRuleCatalog).mockResolvedValue(RULES);
    renderWithQueryClient(<RulesSection />);
    await screen.findByText("DB Multi-AZ 미설정");

    fireEvent.click(screen.getByRole("button", { name: /심각/ }));

    expect(screen.getByText("DB Multi-AZ 미설정")).toBeInTheDocument();
    expect(screen.queryByText("WAF 미연결")).not.toBeInTheDocument();
  });

  it("카테고리 필터를 다시 누르면 해제된다", async () => {
    vi.mocked(api.getValidationRuleCatalog).mockResolvedValue(RULES);
    renderWithQueryClient(<RulesSection />);
    await screen.findByText("DB Multi-AZ 미설정");

    const securityButton = screen.getAllByRole("button", { name: /보안/ }).find((button) => button.hasAttribute("aria-pressed"))!;
    fireEvent.click(securityButton);
    expect(screen.queryByText("DB Multi-AZ 미설정")).not.toBeInTheDocument();

    fireEvent.click(securityButton);
    await waitFor(() => expect(screen.getByText("DB Multi-AZ 미설정")).toBeInTheDocument());
  });

  it("검색어에 맞는 규칙이 없으면 안내 문구를 보여준다", async () => {
    vi.mocked(api.getValidationRuleCatalog).mockResolvedValue(RULES);
    renderWithQueryClient(<RulesSection />);
    await screen.findByText("DB Multi-AZ 미설정");

    fireEvent.change(screen.getByPlaceholderText("규칙 검색"), { target: { value: "존재하지않는규칙" } });

    expect(await screen.findByText("조건에 맞는 규칙이 없어요.")).toBeInTheDocument();
  });

  it("카드를 누르면 설명이 펼쳐진다(aria-expanded 토글)", async () => {
    vi.mocked(api.getValidationRuleCatalog).mockResolvedValue(RULES);
    renderWithQueryClient(<RulesSection />);
    const card = await screen.findByRole("button", { name: /DB Multi-AZ 미설정/ });

    expect(card).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(card);
    expect(card).toHaveAttribute("aria-expanded", "true");
  });

  it("규칙이 없으면 빈 상태로 렌더된다", async () => {
    vi.mocked(api.getValidationRuleCatalog).mockResolvedValue([]);
    renderWithQueryClient(<RulesSection />);

    expect(await screen.findByText("조건에 맞는 규칙이 없어요.")).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: /전체/ })).getByText("0")).toBeInTheDocument();
  });
});
