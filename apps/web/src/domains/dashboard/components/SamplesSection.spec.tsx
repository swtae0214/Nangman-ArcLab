import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SamplesSection } from "./SamplesSection";
import { SAMPLE_ARCHITECTURES } from "../sample-architectures";
import { renderWithQueryClient } from "@/test/render-with-query-client";
import * as api from "@/lib/api";

const mockRouter = { push: vi.fn() };

vi.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
}));

vi.mock("@/lib/api", () => ({
  listArchitectures: vi.fn(),
  createArchitecture: vi.fn(),
  updateArchitecture: vi.fn(),
}));

const FIRST_SAMPLE = SAMPLE_ARCHITECTURES[0]!;
const FIRST_SAMPLE_SHORT_NAME = FIRST_SAMPLE.name.replace(/^샘플 /, "");

describe("SamplesSection", () => {
  beforeEach(() => {
    mockRouter.push.mockReset();
    vi.mocked(api.listArchitectures).mockReset().mockResolvedValue([]);
    vi.mocked(api.createArchitecture).mockReset();
    vi.mocked(api.updateArchitecture).mockReset();
  });

  it("튜토리얼 카드와 샘플 카드들을 보여준다", () => {
    renderWithQueryClient(<SamplesSection existingDesigns={[]} />);
    expect(screen.getByText("튜토리얼")).toBeInTheDocument();
    expect(screen.getByText(FIRST_SAMPLE_SHORT_NAME)).toBeInTheDocument();
    expect(screen.getByText(FIRST_SAMPLE.description)).toBeInTheDocument();
  });

  it("같은 이름의 설계가 없으면 바로 만들고 그 설계로 이동한다", async () => {
    vi.mocked(api.createArchitecture).mockResolvedValue({ id: "created-id" } as never);
    renderWithQueryClient(<SamplesSection existingDesigns={[]} />);

    fireEvent.click(screen.getByRole("button", { name: new RegExp(FIRST_SAMPLE_SHORT_NAME) }));

    await waitFor(() => expect(api.createArchitecture).toHaveBeenCalledWith({ name: FIRST_SAMPLE.name, graph: FIRST_SAMPLE.graph, isSample: true }));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/architectures/created-id"));
  });

  it("같은 이름의 설계가 이미 있으면 바로 만들지 않고 먼저 확인 다이얼로그를 띄운다", () => {
    renderWithQueryClient(
      <SamplesSection existingDesigns={[{ id: "existing-id", name: FIRST_SAMPLE.name, updatedAt: "2026-01-01T00:00:00.000Z" }]} />,
    );

    fireEvent.click(screen.getByRole("button", { name: new RegExp(FIRST_SAMPLE_SHORT_NAME) }));

    expect(api.createArchitecture).not.toHaveBeenCalled();
    expect(screen.getByText("이전에 만든 설계가 있어요")).toBeInTheDocument();
  });

  it("확인 다이얼로그에서 '그 설계 열기'를 누르면 기존 설계로 이동한다", () => {
    renderWithQueryClient(
      <SamplesSection existingDesigns={[{ id: "existing-id", name: FIRST_SAMPLE.name, updatedAt: "2026-01-01T00:00:00.000Z" }]} />,
    );
    fireEvent.click(screen.getByRole("button", { name: new RegExp(FIRST_SAMPLE_SHORT_NAME) }));
    fireEvent.click(screen.getByRole("button", { name: "그 설계 열기" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/architectures/existing-id");
  });

  it("확인 다이얼로그에서 '새로 만들기'를 누르면 그제서야 새로 만든다", async () => {
    vi.mocked(api.createArchitecture).mockResolvedValue({ id: "new-id" } as never);
    renderWithQueryClient(
      <SamplesSection existingDesigns={[{ id: "existing-id", name: FIRST_SAMPLE.name, updatedAt: "2026-01-01T00:00:00.000Z" }]} />,
    );
    fireEvent.click(screen.getByRole("button", { name: new RegExp(FIRST_SAMPLE_SHORT_NAME) }));
    fireEvent.click(screen.getByRole("button", { name: "새로 만들기" }));
    await waitFor(() => expect(api.createArchitecture).toHaveBeenCalled());
  });
});
