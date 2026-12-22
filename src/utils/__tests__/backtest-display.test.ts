import { describe, expect, it } from "vitest";
import {
  buildBacktestWeightsPayload,
  computeDcaHeroSummary,
  distributeWeightsEqually,
  formatDcaNetProfitDisplay,
  formatDrawdownDisplay,
  formatRelativeMddDisplay,
  normalizeRemainingWeights,
} from "../backtest-display";

describe("formatDrawdownDisplay", () => {
  it("양수 MDD 입력을 음수 부호와 하락 톤으로 표시하고 ▲를 쓰지 않는다", () => {
    const result = formatDrawdownDisplay(58.42);
    expect(result).toEqual({
      text: "-58.4%",
      className: "text-down tabular-nums",
      ariaLabel: "최대 낙폭 하락 -58.4%",
      isMissing: false,
    });
    expect(result.text).not.toContain("▲");
  });

  it("음수 MDD 입력도 동일하게 음수 부호와 하락 톤으로 정규화한다", () => {
    expect(formatDrawdownDisplay(-2)).toEqual({
      text: "-2.0%",
      className: "text-down tabular-nums",
      ariaLabel: "최대 낙폭 하락 -2.0%",
      isMissing: false,
    });
  });

  it("0과 -0은 중립 0.0%로 표시한다", () => {
    expect(formatDrawdownDisplay(0)).toEqual({
      text: "0.0%",
      className: "text-muted-foreground tabular-nums",
      ariaLabel: "최대 낙폭 0.0% 낙폭 없음",
      isMissing: false,
    });
    expect(formatDrawdownDisplay(-0)).toEqual({
      text: "0.0%",
      className: "text-muted-foreground tabular-nums",
      ariaLabel: "최대 낙폭 0.0% 낙폭 없음",
      isMissing: false,
    });
  });

  it("null, undefined, NaN, Infinity는 데이터 없음으로 표시한다", () => {
    for (const value of [null, undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(formatDrawdownDisplay(value)).toEqual({
        text: "데이터 없음",
        className: "text-muted-foreground tabular-nums",
        ariaLabel: "최대 낙폭 데이터 없음",
        isMissing: true,
      });
    }
  });
});

describe("formatRelativeMddDisplay", () => {
  it("양수 상대 낙폭은 +부호, text-down, 낙폭 확대 보조 문구를 반환하고 ▲를 쓰지 않는다", () => {
    const result = formatRelativeMddDisplay(10.0);
    expect(result).toEqual({
      text: "+10.0%p",
      className: "text-down tabular-nums",
      subLabel: "낙폭 확대",
      ariaLabel: "상대 낙폭 벤치마크보다 10.0%p 더 큰 낙폭",
      isMissing: false,
    });
    expect(result.text).not.toContain("▲");
  });

  it("음수 상대 낙폭(낙폭 방어)은 중립 text-foreground와 낙폭 방어 보조 문구를 반환한다", () => {
    expect(formatRelativeMddDisplay(-1.0379)).toEqual({
      text: "-1.0%p",
      className: "text-foreground tabular-nums",
      subLabel: "낙폭 방어",
      ariaLabel: "상대 낙폭 벤치마크보다 1.0%p 작은 낙폭",
      isMissing: false,
    });
    expect(formatRelativeMddDisplay(-12)).toEqual({
      text: "-12.0%p",
      className: "text-foreground tabular-nums",
      subLabel: "낙폭 방어",
      ariaLabel: "상대 낙폭 벤치마크보다 12.0%p 작은 낙폭",
      isMissing: false,
    });
  });

  it("0과 -0은 중립 0.0%p로 표시한다", () => {
    expect(formatRelativeMddDisplay(0)).toEqual({
      text: "0.0%p",
      className: "text-muted-foreground tabular-nums",
      subLabel: null,
      ariaLabel: "상대 낙폭 벤치마크와 동일 0.0%p",
      isMissing: false,
    });
    expect(formatRelativeMddDisplay(-0)).toEqual({
      text: "0.0%p",
      className: "text-muted-foreground tabular-nums",
      subLabel: null,
      ariaLabel: "상대 낙폭 벤치마크와 동일 0.0%p",
      isMissing: false,
    });
  });

  it("null과 NaN은 데이터 없음으로 표시한다", () => {
    for (const value of [null, Number.NaN]) {
      expect(formatRelativeMddDisplay(value)).toEqual({
        text: "데이터 없음",
        className: "text-muted-foreground tabular-nums",
        subLabel: null,
        ariaLabel: "상대 낙폭 데이터 없음",
        isMissing: true,
      });
    }
  });
});

describe("computeDcaHeroSummary", () => {
  it("총 납입액 > 최종 평가액 손실 구간에서 순손익과 원금 대비 수익률을 계산한다", () => {
    const summary = computeDcaHeroSummary({
      finalValue: 119_426_005,
      totalInvested: 130_000_000,
    });
    expect(summary.mode).toBe("net-profit-loss");
    expect(summary.netProfitLoss).toBe(-10_573_995);
    expect(summary.simpleReturnRate).toBeCloseTo(-8.13384, 4);
    expect(summary.isLoss).toBe(true);
  });

  it("수익 구간에서 양수 순손익과 수익률을 계산한다", () => {
    const summary = computeDcaHeroSummary({
      finalValue: 143_000_000,
      totalInvested: 130_000_000,
    });
    expect(summary).toEqual({
      mode: "net-profit-loss",
      netProfitLoss: 13_000_000,
      simpleReturnRate: 10,
      isLoss: false,
    });
  });

  it("보합 구간에서 0원 / 0%를 반환한다", () => {
    const summary = computeDcaHeroSummary({
      finalValue: 100_000_000,
      totalInvested: 100_000_000,
    });
    expect(summary).toEqual({
      mode: "net-profit-loss",
      netProfitLoss: 0,
      simpleReturnRate: 0,
      isLoss: false,
    });
  });

  it("총 납입액이 null이거나 0 이하이면 추정하지 않고 xirr-fallback을 반환한다", () => {
    for (const totalInvested of [null, 0, -1000]) {
      expect(
        computeDcaHeroSummary({
          finalValue: 106_498_577,
          totalInvested,
        }),
      ).toEqual({
        mode: "xirr-fallback",
        netProfitLoss: null,
        simpleReturnRate: null,
        isLoss: false,
      });
    }
  });
});

describe("formatDcaNetProfitDisplay", () => {
  it("원 단위 반올림 금액이 0이면(-0.3, +0.4, 0) 보합으로 표시한다", () => {
    for (const [netProfitLoss, rate] of [
      [-0.3, -0.00003],
      [0.4, 0.00004],
      [0, 0],
    ] as const) {
      expect(formatDcaNetProfitDisplay(netProfitLoss, rate)).toEqual({
        text: "₩0 (0.0%)",
        className: "text-muted-foreground tabular-nums",
        ariaLabel: "총 납입액 대비 순손익 보합 0원, 0.0%",
      });
    }
  });

  it("반올림 금액이 0이 아니지만 수익률이 0.0%로 반올림되면 -0.0%/+0.0% 없이 (0.0%)로 표시한다", () => {
    const lossRate = (-10_000 / 130_000_000) * 100;
    expect(formatDcaNetProfitDisplay(-10_000, lossRate)).toEqual({
      text: "▼ -₩10,000 (0.0%)",
      className: "text-down tabular-nums",
      ariaLabel: "총 납입액 대비 순손익 하락 -10,000원, 0.0%",
    });

    const gainRate = (10_000 / 130_000_000) * 100;
    expect(formatDcaNetProfitDisplay(10_000, gainRate)).toEqual({
      text: "▲ +₩10,000 (0.0%)",
      className: "text-up tabular-nums",
      ariaLabel: "총 납입액 대비 순손익 상승 +10,000원, 0.0%",
    });
  });

  it("일반 손실/수익 구간(-10,573,995원, +10,573,995원)을 정확히 포맷한다", () => {
    expect(formatDcaNetProfitDisplay(-10_573_995, (-10_573_995 / 130_000_000) * 100)).toEqual({
      text: "▼ -₩10,573,995 (-8.1%)",
      className: "text-down tabular-nums",
      ariaLabel: "총 납입액 대비 순손익 하락 -10,573,995원, -8.1%",
    });

    expect(formatDcaNetProfitDisplay(10_573_995, (10_573_995 / 130_000_000) * 100)).toEqual({
      text: "▲ +₩10,573,995 (+8.1%)",
      className: "text-up tabular-nums",
      ariaLabel: "총 납입액 대비 순손익 상승 +10,573,995원, +8.1%",
    });
  });
});

describe("비중 조정 유틸", () => {
  it("distributeWeightsEqually는 3종목에 34/33/33(합계 100)으로 균등 배분한다", () => {
    const result = distributeWeightsEqually(["005930", "000660", "035420"]);
    expect(result).toEqual({ "005930": 34, "000660": 33, "035420": 33 });
    expect(Object.values(result).reduce((sum, v) => sum + v, 0)).toBe(100);
  });

  it("distributeWeightsEqually는 2종목에 50/50으로 균등 배분한다", () => {
    expect(distributeWeightsEqually(["005930", "000660"])).toEqual({
      "005930": 50,
      "000660": 50,
    });
  });

  it("normalizeRemainingWeights는 남은 종목 합계가 이미 100이면 기존 비율을 유지한다", () => {
    expect(
      normalizeRemainingWeights([
        { symbol: "005930", weight: 60 },
        { symbol: "000660", weight: 40 },
      ]),
    ).toEqual({ "005930": 60, "000660": 40 });
  });

  it("normalizeRemainingWeights는 남은 종목 합계가 100이 아니면 비례 배분해 합계 100으로 정규화한다", () => {
    const result = normalizeRemainingWeights([
      { symbol: "005930", weight: 30 },
      { symbol: "000660", weight: 30 },
    ]);
    expect(result).toEqual({ "005930": 50, "000660": 50 });
  });

  it("buildBacktestWeightsPayload는 활성 양수 종목만 payload에 포함한다", () => {
    expect(
      buildBacktestWeightsPayload(["005930", "000660"], {
        "005930": 60,
        "000660": 40,
        "035420": 0,
      }),
    ).toEqual({ "005930": 60, "000660": 40 });
  });
});
