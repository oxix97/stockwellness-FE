import { AxiosError, type AxiosResponse } from "axios";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Phase4Result } from "../Phase4Result";

vi.mock("@/hooks/use-portfolio", () => ({ usePortfolioAdvice: vi.fn() }));
vi.mock("canvas-confetti", () => ({ default: vi.fn() }));

import { usePortfolioAdvice } from "@/hooks/use-portfolio";

const mockAdvice = vi.mocked(usePortfolioAdvice);

function adviceState(state: Partial<ReturnType<typeof usePortfolioAdvice>>) {
  mockAdvice.mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: false,
    error: null,
    ...state,
  } as unknown as ReturnType<typeof usePortfolioAdvice>);
}

function renderAndRevealAdvice() {
  render(<Phase4Result portfolioId="1" asOfDate="2026-12-18" onComplete={vi.fn()} />);
  act(() => {
    vi.advanceTimersByTime(900);
  });
}

describe("Phase4Result AI 1차 진단 상태", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("503 P007이면 로딩 문구 대신 준비 중 안내를 보여주고 원시 오류를 노출하지 않는다", () => {
    adviceState({
      isError: true,
      error: new AxiosError("Request failed with status code 503", "ERR_BAD_RESPONSE", undefined, undefined, {
        status: 503,
        data: { success: false, code: "P007", message: "현재 AI 조언 기능이 비활성화되어 있습니다." },
      } as AxiosResponse),
    });

    renderAndRevealAdvice();

    expect(screen.getByText(/AI 조언 기능을 사용할 수 없어요/)).toBeInTheDocument();
    expect(screen.queryByText("분석 데이터를 불러오는 중...")).not.toBeInTheDocument();
    expect(screen.queryByText(/Request failed|P007|비활성화되어 있습니다/)).not.toBeInTheDocument();
  });

  it("그 밖의 오류는 친화 문구로 안내하고 로딩 상태로 남지 않는다", () => {
    adviceState({ isError: true, error: new Error("Network Error: socket hang up") });

    renderAndRevealAdvice();

    expect(screen.getByText("AI 진단을 아직 불러오지 못했어요. 포트폴리오 화면에서 다시 확인해 주세요.")).toBeInTheDocument();
    expect(screen.queryByText("분석 데이터를 불러오는 중...")).not.toBeInTheDocument();
    expect(screen.queryByText(/socket hang up/)).not.toBeInTheDocument();
  });

  it("조회 중에는 로딩 문구를 유지한다", () => {
    adviceState({ isLoading: true });

    renderAndRevealAdvice();

    expect(screen.getByText("분석 데이터를 불러오는 중...")).toBeInTheDocument();
  });
});
