import { describe, expect, it } from "vitest";
import type { CorrelationMatrix } from "@/types/api";
import {
  correlationCellLabel,
  formatCorrelation,
  readCorrelation,
  summarizeCorrelation,
} from "../correlation";

const PARTIAL: CorrelationMatrix = {
  AAPL: { AAPL: 1, MSFT: 0, TLT: -0.45, NEW: null },
  MSFT: { AAPL: 0, MSFT: 1, TLT: 0.2, NEW: null },
  TLT: { AAPL: -0.45, MSFT: 0.2, TLT: 1, NEW: null },
  NEW: { AAPL: null, MSFT: null, TLT: null, NEW: 1 },
};

describe("readCorrelation", () => {
  it("숫자 셀은 그대로, 0과 음수도 그대로 반환한다", () => {
    const matrix: CorrelationMatrix = { A: { A: 1, B: 0, C: -0.45 } };

    expect(readCorrelation(matrix, "A", "B")).toBe(0);
    expect(readCorrelation(matrix, "A", "C")).toBe(-0.45);
    expect(readCorrelation(matrix, "A", "A")).toBe(1);
  });

  it("null·키 누락·NaN·Infinity는 0이 아니라 null을 반환한다", () => {
    const matrix = { A: { B: null, C: NaN, D: Infinity } } as unknown as CorrelationMatrix;

    expect(readCorrelation(matrix, "A", "B")).toBeNull();
    expect(readCorrelation(matrix, "A", "C")).toBeNull();
    expect(readCorrelation(matrix, "A", "D")).toBeNull();
    expect(readCorrelation(matrix, "A", "E")).toBeNull();
    expect(readCorrelation(matrix, "Z", "A")).toBeNull();
  });
});

describe("formatCorrelation", () => {
  it("소수 둘째 자리로 표시하고 0.99 이상은 1.0으로 표시한다", () => {
    expect(formatCorrelation(0.2)).toBe("0.20");
    expect(formatCorrelation(-0.45)).toBe("-0.45");
    expect(formatCorrelation(0)).toBe("0.00");
    expect(formatCorrelation(1)).toBe("1.0");
  });

  it("0으로 반올림되는 음수는 -0.00이 아니라 0.00으로 표시한다", () => {
    expect(formatCorrelation(-0.004)).toBe("0.00");
    expect(formatCorrelation(-0.005)).not.toBe("-0.00");
  });
});

describe("summarizeCorrelation", () => {
  it("일부 쌍만 null이면 null 쌍 수만 센다", () => {
    expect(summarizeCorrelation(PARTIAL)).toEqual({
      tickers: ["AAPL", "MSFT", "TLT", "NEW"],
      pairCount: 6,
      missingPairCount: 3,
    });
  });

  it("모든 쌍이 null이면 pairCount와 missingPairCount가 같다", () => {
    const matrix: CorrelationMatrix = { AAPL: { AAPL: 1, NEW: null }, NEW: { AAPL: null, NEW: 1 } };

    expect(summarizeCorrelation(matrix)).toMatchObject({ pairCount: 1, missingPairCount: 1 });
  });

  it("종목이 1개면 쌍이 0개이고 계산 불가 쌍도 0개다", () => {
    expect(summarizeCorrelation({ AAPL: { AAPL: 1 } })).toMatchObject({ pairCount: 0, missingPairCount: 0 });
  });

  it("한 방향만 null이거나 키가 빠진 쌍도 계산 불가로 센다", () => {
    const missingKey: CorrelationMatrix = { A: { A: 1, B: 0.3 }, B: { B: 1 } };
    const oneWayNull: CorrelationMatrix = { A: { A: 1, B: 0.3 }, B: { A: null, B: 1 } };

    expect(summarizeCorrelation(missingKey).missingPairCount).toBe(1);
    expect(summarizeCorrelation(oneWayNull).missingPairCount).toBe(1);
  });
});

describe("correlationCellLabel", () => {
  it("null은 계산 불가, 숫자는 화면 표시와 같은 값으로 읽는다", () => {
    expect(correlationCellLabel("AAPL", "NEW", null)).toBe("AAPL · NEW 상관계수 계산 불가 (데이터 부족)");
    expect(correlationCellLabel("AAPL", "TLT", -0.45)).toBe("AAPL · TLT 상관계수 -0.45");
    expect(correlationCellLabel("AAPL", "MSFT", 0)).toBe("AAPL · MSFT 상관계수 0.00");
  });
});
