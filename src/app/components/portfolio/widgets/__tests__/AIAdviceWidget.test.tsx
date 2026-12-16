import { AxiosError, type AxiosResponse } from "axios";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithQuery } from "@/test/test-utils";
import { AIAdviceWidget } from "../AIAdviceWidget";

vi.mock("@/hooks/use-portfolio", () => ({
  usePortfolioAdvice: vi.fn(),
  useCreateAdvice: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { usePortfolioAdvice, useCreateAdvice } from "@/hooks/use-portfolio";

const mockAdvice = vi.mocked(usePortfolioAdvice);
const mockCreate = vi.mocked(useCreateAdvice);

const advice = (createdAt: string) => ({
  action: "유지",
  content: "분산 상태가 양호합니다.",
  createdAt,
});

describe("AIAdviceWidget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreate.mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as unknown as ReturnType<
      typeof useCreateAdvice
    >);
  });

  it.each([
    ["offset 없는 UTC(LocalDateTime)", "2026-12-16T03:59:07.011180388"],
    ["명시적 UTC(Z)", "2026-12-16T03:59:07Z"],
    ["KST OffsetDateTime(+09:00)", "2026-12-16T12:59:05+09:00"],
  ])("%s 타임스탬프를 이중 변환 없이 KST 12:59로 표시한다", (_label, createdAt) => {
    mockAdvice.mockReturnValue({
      data: advice(createdAt),
      isLoading: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof usePortfolioAdvice>);

    renderWithQuery(<AIAdviceWidget />);

    expect(screen.getByText("업데이트: 2026.12.16 12:59")).toBeInTheDocument();
  });

  it("파싱할 수 없는 createdAt은 '—'로 표시하고 깨지지 않는다", () => {
    mockAdvice.mockReturnValue({
      data: advice("not-a-date"),
      isLoading: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof usePortfolioAdvice>);

    renderWithQuery(<AIAdviceWidget />);

    expect(screen.getByText("업데이트: —")).toBeInTheDocument();
  });

  it("503 P007(AI 조언 비활성화)은 준비 중 안내를 보여주고 원시 오류를 노출하지 않는다", () => {
    const error = new AxiosError("Request failed with status code 503", "ERR_BAD_RESPONSE", undefined, undefined, {
      status: 503,
      data: { success: false, code: "P007", message: "현재 AI 조언 기능이 비활성화되어 있습니다." },
    } as AxiosResponse);
    mockAdvice.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error,
    } as unknown as ReturnType<typeof usePortfolioAdvice>);

    renderWithQuery(<AIAdviceWidget />);

    expect(screen.getByText("AI 조언 기능을 준비 중입니다.")).toBeInTheDocument();
    expect(screen.queryByText(/Request failed|AxiosError|P007/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "분석 시작하기" })).not.toBeInTheDocument();
  });

  it("그 밖의 오류는 기존 재시도 안내를 유지한다", () => {
    mockAdvice.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("boom"),
    } as unknown as ReturnType<typeof usePortfolioAdvice>);

    renderWithQuery(<AIAdviceWidget />);

    expect(screen.getByText("AI 조언을 가져올 수 없습니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "분석 시작하기" })).toBeInTheDocument();
  });
});
