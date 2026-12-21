import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../client", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

import { apiClient } from "../client";
import { portfolioApi } from "../portfolio";
import { makeValuation, makeDiversification, makeRebalancing, makeAdvice, makePortfolio } from "@/test/fixtures";

const mockClient = apiClient as unknown as {
  get: ReturnType<typeof vi.fn>;
  post: ReturnType<typeof vi.fn>;
  put: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
};

describe("portfolioApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getValuation — GET /v1/portfolios/:id/analysis/valuation 호출", async () => {
    const valuation = makeValuation();
    mockClient.get.mockResolvedValue(valuation);

    const result = await portfolioApi.getValuation("1");

    expect(mockClient.get).toHaveBeenCalledWith("/v1/portfolios/1/analysis/valuation");
    expect(result).toEqual(valuation);
  });

  it("getDiversification — GET /v1/portfolios/:id/analysis/diversification 호출", async () => {
    const diversification = makeDiversification();
    mockClient.get.mockResolvedValue(diversification);

    const result = await portfolioApi.getDiversification("1");

    expect(mockClient.get).toHaveBeenCalledWith("/v1/portfolios/1/analysis/diversification");
    expect(result).toEqual(diversification);
  });

  it("getRebalancing — GET /v1/portfolios/:id/analysis/rebalancing 호출", async () => {
    const rebalancing = makeRebalancing();
    mockClient.get.mockResolvedValue(rebalancing);

    const result = await portfolioApi.getRebalancing("1");

    expect(mockClient.get).toHaveBeenCalledWith("/v1/portfolios/1/analysis/rebalancing");
    expect(result).toEqual(rebalancing);
  });

  it("getAdvice — GET /v1/portfolios/:id/advice/latest 호출 (정상)", async () => {
    const advice = makeAdvice();
    mockClient.get.mockResolvedValue(advice);

    const result = await portfolioApi.getAdvice("1");

    expect(mockClient.get).toHaveBeenCalledWith("/v1/portfolios/1/advice/latest");
    expect(result).toEqual(advice);
  });

  it("createAdvice — POST /v1/portfolios/:id/advice 호출", async () => {
    const advice = makeAdvice();
    mockClient.post.mockResolvedValue(advice);

    const result = await portfolioApi.createAdvice("1");

    expect(mockClient.post).toHaveBeenCalledWith("/v1/portfolios/1/advice");
    expect(result).toEqual(advice);
  });

  it("getAdvice — 서버가 null 반환 시 null 반환", async () => {
    mockClient.get.mockResolvedValue(null);

    const result = await portfolioApi.getAdvice("1");

    expect(result).toBeNull();
  });

  it("getHoldings — GET /v1/portfolios/:id 호출", async () => {
    const portfolio = makePortfolio();
    mockClient.get.mockResolvedValue(portfolio);

    const result = await portfolioApi.getHoldings("1");

    expect(mockClient.get).toHaveBeenCalledWith("/v1/portfolios/1");
    expect(result).toEqual(portfolio);
  });

  it("create — POST /v1/portfolios 호출 후 ID 반환", async () => {
    mockClient.post.mockResolvedValue(42);

    const id = await portfolioApi.create({ name: "테스트", description: "설명", items: [] });

    expect(mockClient.post).toHaveBeenCalledWith("/v1/portfolios", {
      name: "테스트",
      description: "설명",
      items: [],
    });
    expect(id).toBe(42);
  });

  it("createSimulated — 수량·매입가·통화 없이 simulated 계약만 전송", async () => {
    const response = { portfolioId: 42, asOfDate: "2026-08-07" };
    mockClient.post.mockResolvedValue(response);

    const result = await portfolioApi.createSimulated({
      name: "가상 포트폴리오",
      description: "장기 투자",
      totalAmount: 10_000_000,
      items: [{ symbol: "005930", targetWeight: 100 }],
    });

    expect(mockClient.post).toHaveBeenCalledWith("/v1/portfolios/simulated", {
      name: "가상 포트폴리오",
      description: "장기 투자",
      totalAmount: 10_000_000,
      items: [{ symbol: "005930", targetWeight: 100 }],
    });
    expect(result).toEqual(response);
  });

  it("runBacktest — POST /v1/portfolios/:id/analysis/backtest 호출", async () => {
    const backtest = { dailyResults: [] };
    mockClient.post.mockResolvedValue(backtest);

    const params = {
      strategy: "DCA" as const,
      amount: 1_000_000,
      primaryBenchmark: "KOSPI" as const,
      period: "1Y" as const,
      rebalancingPeriod: "NONE" as const,
      dividendReinvested: true,
    };
    const result = await portfolioApi.runBacktest("1", params);

    expect(mockClient.post).toHaveBeenCalledWith("/v1/portfolios/1/analysis/backtest", params);
    expect(result).toEqual(backtest);
  });

  it("getCorrelation — GET /v1/portfolios/:id/analysis/correlation, null 셀을 0으로 바꾸지 않고 그대로 반환", async () => {
    const matrix = { AAPL: { AAPL: 1, NEW: null }, NEW: { AAPL: null, NEW: 1 } };
    mockClient.get.mockResolvedValue(matrix);

    const result = await portfolioApi.getCorrelation("1");

    expect(mockClient.get).toHaveBeenCalledWith("/v1/portfolios/1/analysis/correlation");
    expect(result).toEqual(matrix);
    expect(result.AAPL.NEW).toBeNull();
  });

  it("getInceptionChart — GET /v1/portfolios/:id/analysis/performance/inception/chart 호출", async () => {
    const chart = { portfolioInceptionDate: "2025-01-01", dailyResults: [], comparisons: [] };
    mockClient.get.mockResolvedValue(chart);

    const result = await portfolioApi.getInceptionChart("1");

    expect(mockClient.get).toHaveBeenCalledWith("/v1/portfolios/1/analysis/performance/inception/chart");
    expect(result).toEqual(chart);
  });

  it("updatePortfolio — PUT /v1/portfolios/:id 호출", async () => {
    mockClient.put.mockResolvedValue(undefined);

    const body = {
      name: "수정된 포트폴리오",
      description: "수정됨",
      items: [
        { symbol: "005930", quantity: 5, purchasePrice: 70000, currency: "KRW", assetType: "STOCK" as const, targetWeight: 60 },
        { symbol: "SPY", quantity: 1, purchasePrice: 500, currency: "USD", assetType: "STOCK" as const, targetWeight: 40 },
      ],
    };
    await portfolioApi.updatePortfolio("1", body);

    expect(mockClient.put).toHaveBeenCalledWith("/v1/portfolios/1", body);
  });

  it("deletePortfolio — DELETE /v1/portfolios/:id 호출", async () => {
    mockClient.delete.mockResolvedValue(undefined);

    await portfolioApi.deletePortfolio("1");

    expect(mockClient.delete).toHaveBeenCalledWith("/v1/portfolios/1");
  });

  it("getHealth — GET /v1/portfolios/:id/health 호출", async () => {
    const health = { overallScore: 85, summary: "Good" };
    mockClient.get.mockResolvedValue(health);

    const result = await portfolioApi.getHealth("1");

    expect(mockClient.get).toHaveBeenCalledWith("/v1/portfolios/1/health");
    expect(result).toEqual(health);
  });

  it("getAnalysisSummary — GET /v1/portfolios/:id/analysis/summary 호출", async () => {
    const summary = { valuation: {}, diversification: {}, rebalancing: {}, itemContributions: {} };
    mockClient.get.mockResolvedValue(summary);

    const result = await portfolioApi.getAnalysisSummary("1");

    expect(mockClient.get).toHaveBeenCalledWith("/v1/portfolios/1/analysis/summary");
    expect(result).toEqual(summary);
  });

  it("getValuation·getRebalancing·getAnalysisSummary는 명시적 null과 실제 숫자 0을 변환 없이 그대로 반환한다", async () => {
    const nullableValuation = makeValuation({
      cagr: null,
      volatility: null,
      alpha: null,
      mdd: null,
      sharpeRatio: null,
      beta: null,
    });
    const zeroMetricValuation = makeValuation({
      currentTotalValue: 0,
      totalProfitLoss: 0,
      totalReturnRate: 0,
      dailyProfitLoss: 0,
      dailyReturnRate: 0,
      cagr: 0,
      volatility: 0,
      alpha: 0,
      mdd: 0,
      sharpeRatio: 0,
      beta: 0,
    });
    const rebalancingWithNullAndZero = makeRebalancing({
      totalValue: 1_000_000,
      items: [
        makeRebalancing({
          totalValue: 1_000_000,
        }).items[0],
        {
          symbol: "964003",
          name: "영원종목",
          currentWeight: 0,
          targetWeight: 50,
          diffWeight: 50,
          currentQuantity: 10,
          currentPrice: 0,
          recommendedQuantity: null,
          expectedTradeAmount: null,
        },
        {
          symbol: "000660",
          name: "무변동종목",
          currentWeight: 50,
          targetWeight: 50,
          diffWeight: 0,
          currentQuantity: 10,
          currentPrice: 75_000,
          recommendedQuantity: 0,
          expectedTradeAmount: 0,
        },
      ],
    });
    const summaryPayload = {
      valuation: nullableValuation,
      diversification: makeDiversification({ totalValue: null }),
      rebalancing: rebalancingWithNullAndZero,
      itemContributions: {},
    };

    mockClient.get
      .mockResolvedValueOnce(nullableValuation)
      .mockResolvedValueOnce(rebalancingWithNullAndZero)
      .mockResolvedValueOnce(summaryPayload)
      .mockResolvedValueOnce(zeroMetricValuation);

    const valuationResult = await portfolioApi.getValuation("1");
    expect(valuationResult.mdd).toBeNull();
    expect(valuationResult.sharpeRatio).toBeNull();
    expect(valuationResult.cagr).toBeNull();
    expect(valuationResult.volatility).toBeNull();
    expect(valuationResult.alpha).toBeNull();
    expect(valuationResult.beta).toBeNull();

    const rebalancingResult = await portfolioApi.getRebalancing("1");
    expect(rebalancingResult.items[1].recommendedQuantity).toBeNull();
    expect(rebalancingResult.items[1].expectedTradeAmount).toBeNull();
    expect(rebalancingResult.items[2].recommendedQuantity).toBe(0);
    expect(rebalancingResult.items[2].expectedTradeAmount).toBe(0);

    const summaryResult = await portfolioApi.getAnalysisSummary("1");
    expect(summaryResult.valuation.mdd).toBeNull();
    expect(summaryResult.diversification.totalValue).toBeNull();
    expect(summaryResult.rebalancing.items[1].recommendedQuantity).toBeNull();
    expect(summaryResult.rebalancing.items[2].expectedTradeAmount).toBe(0);

    const zeroValuationResult = await portfolioApi.getValuation("1");
    expect(zeroValuationResult.mdd).toBe(0);
    expect(zeroValuationResult.sharpeRatio).toBe(0);
    expect(zeroValuationResult.cagr).toBe(0);
    expect(zeroValuationResult.volatility).toBe(0);
    expect(zeroValuationResult.alpha).toBe(0);
    expect(zeroValuationResult.beta).toBe(0);
  });
});
