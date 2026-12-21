import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { waitFor, act } from "@testing-library/react";
import { renderHookWithQuery, setAuthState, clearAuthState } from "@/test/test-utils";
import { useBacktest, usePortfolioSimulation, sliceByPeriod, computeMetrics, Period } from "../use-backtest";
import type { BacktestResponse, PortfolioInceptionChartResponse } from "@/types/api";

vi.mock("@/api/portfolio", () => ({
  portfolioApi: {
    runBacktest: vi.fn(),
    getInceptionChart: vi.fn(),
  },
}));

import { portfolioApi } from "@/api/portfolio";
const mockRunBacktest = portfolioApi.runBacktest as ReturnType<typeof vi.fn>;
const mockGetInceptionChart = portfolioApi.getInceptionChart as ReturnType<typeof vi.fn>;

/** 거래일 N일치 더미 백테스트 결과 생성 */
function makeDailyResults(n: number): BacktestResponse["dailyResults"] {
  return Array.from({ length: n }, (_, i) => ({
    date: `2025-01-${String(i + 1).padStart(2, "0")}`,
    totalValue: 10_000_000 + i * 10_000,
    totalInvested: 10_000_000,
    returnRate: i * 0.1,
    benchmarkReturnRate: i * 0.05,
    benchmarkReturnRates: { SPY: i * 0.05 },
  })) as any;
}

describe("useBacktest", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuthState({ portfolioId: "1" });
  });

  afterEach(() => {
    clearAuthState();
  });

  it("초기 상태: data/metrics undefined, isLoading false", () => {
    const { result } = renderHookWithQuery(() => useBacktest());
    expect(result.current.data).toBeUndefined();
    expect(result.current.metrics).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isError).toBe(false);
  });

  it("run 호출 시 portfolioApi.runBacktest 실행 및 데이터 반환", async () => {
    const dailyResults = makeDailyResults(10);
    mockRunBacktest.mockResolvedValue({ dailyResults });

    const { result } = renderHookWithQuery(() => useBacktest());

    act(() => {
      result.current.run({ strategy: "LUMP_SUM", amount: 10_000_000 });
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data?.dailyResults).toHaveLength(10);
    expect(mockRunBacktest).toHaveBeenCalledWith("1", {
      strategy: "LUMP_SUM",
      amount: 10_000_000,
      primaryBenchmark: "KOSPI",
      period: "1Y",
      rebalancingPeriod: "NONE",
      dividendReinvested: true,
    });
    const [, request] = mockRunBacktest.mock.calls[0];
    expect(request).not.toHaveProperty("benchmarkTicker");
    expect(request.period).not.toBe("1y");
  });

  it("기본 벤치마크를 명시적으로 KOSPI로 보내고 SPY 티커를 만들지 않는다", async () => {
    mockRunBacktest.mockResolvedValue({ dailyResults: makeDailyResults(2) });

    const { result } = renderHookWithQuery(() => useBacktest());

    act(() => {
      result.current.run({ strategy: "DCA", amount: 1_000_000, period: "1Y" });
    });

    await waitFor(() => expect(result.current.data).toBeDefined());
    const [, request] = mockRunBacktest.mock.calls[0];
    expect(request.primaryBenchmark).toBe("KOSPI");
    expect(request).not.toHaveProperty("benchmarkTicker");
  });

  it.each([
    { code: "KOSPI" as const, totalReturn: 3, alpha: 1, beta: 0.1, relativeMdd: -4 },
    { code: "KOSDAQ" as const, totalReturn: 7, alpha: 3, beta: 0.3, relativeMdd: -8 },
    { code: "SP500" as const, totalReturn: 12, alpha: 7, beta: 0.9, relativeMdd: -12 },
  ])("$code primary comparison supplies its own scalar metrics", async (primary) => {
    const comparisons = [
      { ticker: "KOSPI", indexName: "KOSPI", totalReturn: 3, alpha: 1, beta: 0.1, relativeMdd: -4 },
      { ticker: "KOSDAQ", indexName: "KOSDAQ", totalReturn: 7, alpha: 3, beta: 0.3, relativeMdd: -8 },
      { ticker: "SP500", indexName: "S&P 500", totalReturn: 12, alpha: 7, beta: 0.9, relativeMdd: -12 },
    ];
    mockRunBacktest.mockResolvedValue({
      dailyResults: makeDailyResults(2),
      primaryBenchmark: primary.code,
      totalReturnRate: 99,
      alpha: 98,
      beta: 97,
      relativeMdd: 96,
      comparisons,
    });

    const { result } = renderHookWithQuery(() => useBacktest());
    act(() => {
      result.current.run({ strategy: "LUMP_SUM", amount: 1_000_000, primaryBenchmark: primary.code, dividendReinvested: false });
    });

    await waitFor(() => expect(result.current.comparison?.ticker).toBe(primary.code));
    const [, request] = mockRunBacktest.mock.calls[0];
    expect(request.primaryBenchmark).toBe(primary.code);
    expect(request.dividendReinvested).toBe(false);
    expect(result.current.metrics).toMatchObject({
      benchmarkReturn: primary.totalReturn,
      outperformance: primary.alpha,
      alpha: primary.alpha,
      beta: primary.beta,
      relativeMdd: primary.relativeMdd,
    });
  });

  it("서버 beta와 primary comparison beta가 null이면 metrics·serverMetrics의 beta를 0이 아닌 null로 둔다", async () => {
    mockRunBacktest.mockResolvedValue({
      dailyResults: makeDailyResults(2),
      primaryBenchmark: "KOSPI",
      totalReturnRate: 1,
      alpha: null,
      beta: null,
      comparisons: [{ benchmarkCode: "KOSPI", indexName: "KOSPI", totalReturn: 0.5, alpha: null, beta: null, relativeMdd: null }],
    });

    const { result } = renderHookWithQuery(() => useBacktest());
    act(() => {
      result.current.run({ strategy: "LUMP_SUM", amount: 1_000_000, primaryBenchmark: "KOSPI", dividendReinvested: false });
    });

    await waitFor(() => expect(result.current.metrics).not.toBeNull());
    expect(result.current.metrics!.beta).toBeNull();
    expect(result.current.serverMetrics!.beta).toBeNull();
  });

  it("getMetrics — dailyResults 비어있으면 null", async () => {
    mockRunBacktest.mockResolvedValue({ dailyResults: [], totalReturnRate: undefined });

    const { result } = renderHookWithQuery(() => useBacktest());

    act(() => {
      result.current.run({ strategy: "DCA", amount: 1_000_000, primaryBenchmark: "KOSPI", rebalancingPeriod: "NONE" });
    });

    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.metrics).toBeNull();
  });

  it("getMetrics — 정상 데이터 → totalReturn, mdd, sharpeRatio 범위 검증", async () => {
    const dailyResults = makeDailyResults(252);
    mockRunBacktest.mockResolvedValue({ 
      dailyResults,
      totalReturnRate: 10.5,
      alpha: 2.1,
      mdd: 5.2,
      sharpeRatio: 1.5,
      cagr: 8.0,
      beta: 0.9,
      comparisons: [{ totalReturn: 8.4 }]
    });

    const { result } = renderHookWithQuery(() => useBacktest());

    act(() => {
      result.current.run({ strategy: "LUMP_SUM", amount: 10_000_000, primaryBenchmark: "KOSPI", rebalancingPeriod: "NONE" });
    });

    await waitFor(() => expect(result.current.metrics).not.toBeNull());
    const m = result.current.metrics!;

    // mdd는 양수 (Math.abs 적용됨)
    expect(m.mdd).toBeGreaterThanOrEqual(0);
    // 상승 추세이므로 totalReturn >= 0
    expect(m.totalReturn).toBeGreaterThanOrEqual(0);
    // outperformance = totalReturn - benchmarkReturn (소수점 반올림으로 최대 0.2 오차 허용)
    expect(Math.abs(m.outperformance! - (m.totalReturn! - m.benchmarkReturn!))).toBeLessThanOrEqual(0.2);
  });

  it("API 오류 시 isError true", async () => {
    mockRunBacktest.mockRejectedValue(new Error("서버 오류"));

    const { result } = renderHookWithQuery(() => useBacktest());

    act(() => {
      result.current.run({ strategy: "DCA", amount: 1_000_000, primaryBenchmark: "KOSPI", rebalancingPeriod: "NONE" });
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("computeMetrics", () => {
  it("빈 배열이면 null 반환", () => {
    expect(computeMetrics([])).toBeNull();
  });

  it("totalReturn — 마지막 returnRate", () => {
    const results = makeDailyResults(10);
    const m = computeMetrics(results)!;
    expect(m.totalReturn).toBeCloseTo(Number(results![9].returnRate), 0);
  });

  it("outperformance = totalReturn - benchmarkReturn", () => {
    const results = makeDailyResults(20);
    const m = computeMetrics(results)!;
    expect(Math.abs(m.outperformance! - (m.totalReturn! - m.benchmarkReturn!))).toBeLessThanOrEqual(0.2);
  });

  it("mdd — 상승 추세이면 0, 낙폭 발생 시 음수 반환", () => {
    const rising = makeDailyResults(50);
    expect(computeMetrics(rising)!.mdd).toBe(0);

    const drawdownSeries = [
      { date: "2025-01-01", totalValue: 10_000_000, returnRate: 0 },
      { date: "2025-01-02", totalValue: 12_000_000, returnRate: 20 },
      { date: "2025-01-03", totalValue: 9_600_000, returnRate: -4 },
    ];
    expect(computeMetrics(drawdownSeries)!.mdd).toBe(-20);
  });

  it("미산출 지표(sharpeRatio, sortinoRatio, cagr, recoveryPeriod)와 산출 불가 beta는 null을 반환한다", () => {
    const singlePoint = [{ date: "2025-01-01", portfolioReturnRate: 3.5, benchmarkReturnRates: { KOSPI: 1.2 } }];
    const m = computeMetrics(singlePoint)!;
    expect(m.sharpeRatio).toBeNull();
    expect(m.sortinoRatio).toBeNull();
    expect(m.cagr).toBeNull();
    expect(m.recoveryPeriod).toBeNull();
    expect(m.beta).toBeNull();
    expect(m.mdd).toBe(0);
  });

  it("Beta — 포트폴리오와 벤치마크가 완전히 같으면 1에 근사", () => {
    // 포트폴리오 수익률과 벤치마크 수익률이 완전히 동일한 경우
    const results = Array.from({ length: 100 }, (_, i) => ({
      date: `2025-01-${String(i + 1).padStart(2, "0")}`,
      totalValue: 10_000_000 * (1 + i * 0.001),
      totalInvested: 10_000_000,
      returnRate: i * 0.1,
      benchmarkReturnRate: i * 0.1, // 동일
    }));
    const m = computeMetrics(results)!;
    expect(m.beta).not.toBeNull();
    expect(Math.abs(m.beta! - 1)).toBeLessThan(0.1);
  });
});

describe("sliceByPeriod", () => {
  /** 연속된 날짜의 더미 결과 생성 (기준일로부터 N일 전까지) */
  function makeResults(days: number): BacktestResponse["dailyResults"] {
    const base = new Date("2025-06-01");
    return Array.from({ length: days }, (_, i) => {
      const d = new Date(base);
      d.setDate(d.getDate() - (days - 1 - i));
      return {
        date: d.toISOString().slice(0, 10),
        totalValue: 10_000_000,
        totalInvested: 10_000_000,
        returnRate: 0,
        benchmarkReturnRate: 0,
        benchmarkReturnRates: { SPY: 0 },
      };
    }) as any;
  }

  it("빈 배열이면 빈 배열 반환", () => {
    expect(sliceByPeriod([], "1M")).toEqual([]);
  });

  it("1M — 최근 30일만 반환", () => {
    const results = makeResults(200);
    const sliced = sliceByPeriod(results, "1M");
    expect(sliced!.length).toBeLessThanOrEqual(31);
    expect(sliced!.length).toBeGreaterThan(0);
  });

  it("3M — 90일 기준 슬라이싱", () => {
    const results = makeResults(365);
    const sliced = sliceByPeriod(results, "3M");
    expect(sliced!.length).toBeLessThanOrEqual(91);
    expect(sliced!.length).toBeGreaterThan(0);
  });

  it("전체 데이터가 기간보다 짧으면 전체 반환", () => {
    const results = makeResults(10);
    const sliced = sliceByPeriod(results, "1Y");
    expect(sliced).toHaveLength(10);
  });

  it("sliced 첫 항목이 마지막 날짜 기준 period 이내", () => {
    const results = makeResults(400);
    const sliced = sliceByPeriod(results, "1Y");
    const lastDate = new Date(results![results!.length - 1].date);
    const firstDate = new Date(sliced![0].date);
    const diffDays = (lastDate.getTime() - firstDate.getTime()) / (1000 * 60 * 60 * 24);
    expect(diffDays).toBeLessThanOrEqual(365);
  });
});

describe("usePortfolioSimulation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearAuthState();
  });

  afterEach(() => {
    clearAuthState();
  });

  it("portfolioId 없으면 쿼리 비활성화", () => {
    // clearAuthState 후 portfolioId 없음
    const { result } = renderHookWithQuery(() => usePortfolioSimulation("1Y"));
    expect(result.current.data).toBeUndefined();
    expect(mockGetInceptionChart).not.toHaveBeenCalled();
  });

  it("portfolioId 있으면 자동 조회", async () => {
    const dailyResults: PortfolioInceptionChartResponse["dailyResults"] = Array.from({ length: 5 }, (_, i) => ({
      date: `2025-01-${String(i + 1).padStart(2, "0")}`,
      portfolioReturnRate: i * 0.1,
      benchmarkReturnRates: { "2001": i * 0.05 },
    }));
    mockGetInceptionChart.mockResolvedValue({ portfolioInceptionDate: "2025-01-01", dailyResults, comparisons: [] });
    setAuthState({ portfolioId: "1" });

    const { result } = renderHookWithQuery(() => usePortfolioSimulation("1Y"));

    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data?.dailyResults).toHaveLength(5);
  });

  it("period 변경 시 동일 queryKey — API 재호출 없이 클라이언트 필터링", async () => {
    const dailyResults: PortfolioInceptionChartResponse["dailyResults"] = Array.from({ length: 30 }, (_, i) => ({
      date: `2025-01-${String(i + 1).padStart(2, "0")}`,
      portfolioReturnRate: i * 0.1,
      benchmarkReturnRates: { "2001": i * 0.05 },
    }));
    mockGetInceptionChart.mockResolvedValue({ portfolioInceptionDate: "2025-01-01", dailyResults, comparisons: [] });
    setAuthState({ portfolioId: "1" });

    // 1Y로 첫 조회
    const { result, rerender } = renderHookWithQuery(
      ({ period }: { period: Period }) => usePortfolioSimulation(period),
      { initialProps: { period: "1Y" } }
    );
    await waitFor(() => expect(result.current.data).toBeDefined());

    // 3M으로 변경
    rerender({ period: "3M" });
    await waitFor(() => expect(result.current.data).toBeDefined());

    // API는 최초 1번만 호출
    expect(mockGetInceptionChart).toHaveBeenCalledTimes(1);
  });
});
