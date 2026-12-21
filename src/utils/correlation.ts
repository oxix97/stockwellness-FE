import type { CorrelationMatrix } from "@/types/api";

export interface CorrelationSummary {
  tickers: string[];
  /** 서로 다른 두 종목의 비순서쌍 수 n*(n-1)/2 (대각 제외) */
  pairCount: number;
  /** 한쪽이라도 계산 불가(null·키 누락·비유한값)인 쌍의 수 */
  missingPairCount: number;
}

/**
 * 행렬 셀을 읽는다. null·키 누락·NaN·±Infinity는 0이 아니라 null(계산 불가)로 돌려준다.
 */
export function readCorrelation(matrix: CorrelationMatrix, row: string, col: string): number | null {
  const value: unknown = matrix[row]?.[col];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** 셀 표시 문자열. 0.99 이상은 "1.0", 그 외 소수 둘째 자리. 0으로 반올림되는 음수는 "-0.00"이 아니라 "0.00". */
export function formatCorrelation(value: number): string {
  if (value >= 0.99) return "1.0";
  const text = value.toFixed(2);
  return text === "-0.00" ? "0.00" : text;
}

/**
 * 종목 목록과 계산 불가 쌍 수를 요약한다. 쌍 {a, b}는 a→b 또는 b→a 중 하나라도 null이면 계산 불가로 센다.
 * 이후 평균 등 집계를 추가한다면 null 셀은 분모·분자에서 빼고 "N쌍 중 M쌍 기준"을 함께 표시해야 한다.
 */
export function summarizeCorrelation(matrix: CorrelationMatrix): CorrelationSummary {
  const tickers = Object.keys(matrix);
  let pairCount = 0;
  let missingPairCount = 0;

  for (let i = 0; i < tickers.length; i += 1) {
    for (let j = i + 1; j < tickers.length; j += 1) {
      pairCount += 1;
      if (
        readCorrelation(matrix, tickers[i], tickers[j]) === null ||
        readCorrelation(matrix, tickers[j], tickers[i]) === null
      ) {
        missingPairCount += 1;
      }
    }
  }

  return { tickers, pairCount, missingPairCount };
}

/** 셀의 접근성 라벨. 조사(와/과)는 티커 받침에 따라 달라지므로 쓰지 않는다. */
export function correlationCellLabel(row: string, col: string, value: number | null): string {
  if (value === null) return `${row} · ${col} 상관계수 계산 불가 (데이터 부족)`;
  return `${row} · ${col} 상관계수 ${formatCorrelation(value)}`;
}
