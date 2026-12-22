const ZERO_THRESHOLD = 0.0001;
const WEIGHT_SUM_TOLERANCE = 0.000001;

export interface DrawdownDisplay {
  text: string;
  className: string;
  ariaLabel: string;
  isMissing: boolean;
}

export interface RelativeMddDisplay extends DrawdownDisplay {
  subLabel: "낙폭 확대" | "낙폭 방어" | null;
}

export interface DcaHeroSummary {
  mode: "net-profit-loss" | "xirr-fallback";
  netProfitLoss: number | null;
  simpleReturnRate: number | null;
  isLoss: boolean;
}

/**
 * 최대 낙폭(MDD)을 음수 부호 및 하락 톤으로 포맷한다.
 * 서버가 양수 크기(예: 58.42) 또는 음수(-2)를 내려주더라도 절대값을 음수로 통일하며 ▲를 쓰지 않는다.
 */
export function formatDrawdownDisplay(
  value: number | null | undefined,
  fractionDigits = 1,
): DrawdownDisplay {
  if (value == null || !Number.isFinite(value)) {
    return {
      text: "데이터 없음",
      className: "text-muted-foreground tabular-nums",
      ariaLabel: "최대 낙폭 데이터 없음",
      isMissing: true,
    };
  }

  const magnitude = Math.abs(value);
  if (magnitude < ZERO_THRESHOLD) {
    const zeroText = `${(0).toFixed(fractionDigits)}%`;
    return {
      text: zeroText,
      className: "text-muted-foreground tabular-nums",
      ariaLabel: `최대 낙폭 ${zeroText} 낙폭 없음`,
      isMissing: false,
    };
  }

  const text = `-${magnitude.toFixed(fractionDigits)}%`;
  return {
    text,
    className: "text-down tabular-nums",
    ariaLabel: `최대 낙폭 하락 ${text}`,
    isMissing: false,
  };
}

/**
 * 상대 낙폭(Relative MDD = Portfolio MDD - Benchmark MDD, %p)을 포맷한다.
 * 양수(+): 벤치마크보다 더 큰 낙폭(낙폭 확대, text-down)
 * 음수(-): 벤치마크보다 작은 낙폭(낙폭 방어, 중립 text-foreground)
 */
export function formatRelativeMddDisplay(
  value: number | null | undefined,
  fractionDigits = 1,
): RelativeMddDisplay {
  if (value == null || !Number.isFinite(value)) {
    return {
      text: "데이터 없음",
      className: "text-muted-foreground tabular-nums",
      subLabel: null,
      ariaLabel: "상대 낙폭 데이터 없음",
      isMissing: true,
    };
  }

  if (Math.abs(value) < ZERO_THRESHOLD) {
    const zeroText = `${(0).toFixed(fractionDigits)}%p`;
    return {
      text: zeroText,
      className: "text-muted-foreground tabular-nums",
      subLabel: null,
      ariaLabel: `상대 낙폭 벤치마크와 동일 ${zeroText}`,
      isMissing: false,
    };
  }

  const formattedMagnitude = Math.abs(value).toFixed(fractionDigits);
  if (value > 0) {
    return {
      text: `+${formattedMagnitude}%p`,
      className: "text-down tabular-nums",
      subLabel: "낙폭 확대",
      ariaLabel: `상대 낙폭 벤치마크보다 ${formattedMagnitude}%p 더 큰 낙폭`,
      isMissing: false,
    };
  }

  return {
    text: `-${formattedMagnitude}%p`,
    className: "text-foreground tabular-nums",
    subLabel: "낙폭 방어",
    ariaLabel: `상대 낙폭 벤치마크보다 ${formattedMagnitude}%p 작은 낙폭`,
    isMissing: false,
  };
}

/**
 * 적립식(DCA) 히어로에 표시할 총 납입액 대비 순손익과 원금 대비 수익률을 계산한다.
 * 총 납입액이 없거나 0 이하이면 추정하지 않고 XIRR 폴백 모드를 반환한다.
 */
export function computeDcaHeroSummary({
  finalValue,
  totalInvested,
}: {
  finalValue: number | null | undefined;
  totalInvested: number | null | undefined;
}): DcaHeroSummary {
  if (
    finalValue == null ||
    !Number.isFinite(finalValue) ||
    totalInvested == null ||
    !Number.isFinite(totalInvested) ||
    totalInvested <= 0
  ) {
    return {
      mode: "xirr-fallback",
      netProfitLoss: null,
      simpleReturnRate: null,
      isLoss: false,
    };
  }

  const netProfitLoss = finalValue - totalInvested;
  const simpleReturnRate = (netProfitLoss / totalInvested) * 100;

  return {
    mode: "net-profit-loss",
    netProfitLoss,
    simpleReturnRate,
    isLoss: netProfitLoss < 0,
  };
}

export interface DcaNetProfitDisplay {
  text: string;
  className: string;
  ariaLabel: string;
}

/**
 * 적립식(DCA) 총 납입액 대비 순손익 금액·수익률 표시 문자열·색상·접근성 라벨을 계산한다.
 * - 원 단위 반올림 금액(Math.round)이 0이면 보합으로 처리한다.
 * - 수익률이 소수 첫째 자리에서 0.0으로 반올림되면 부호 없이 0.0%로 표시한다(-0.0%/+0.0% 방지).
 */
export function formatDcaNetProfitDisplay(
  netProfitLoss: number,
  simpleReturnRate: number,
): DcaNetProfitDisplay {
  const roundedAmount = Math.round(netProfitLoss);
  if (roundedAmount === 0) {
    return {
      text: "₩0 (0.0%)",
      className: "text-muted-foreground tabular-nums",
      ariaLabel: "총 납입액 대비 순손익 보합 0원, 0.0%",
    };
  }

  const absAmount = Math.abs(roundedAmount).toLocaleString("ko-KR");
  const roundedRate = Math.round(Math.abs(simpleReturnRate) * 10) / 10;
  const isZeroRate = roundedRate === 0;
  const rateMagnitude = roundedRate.toFixed(1);
  const rateWithSign = isZeroRate
    ? rateMagnitude
    : `${roundedAmount < 0 ? "-" : "+"}${rateMagnitude}`;

  if (roundedAmount < 0) {
    return {
      text: `▼ -₩${absAmount} (${rateWithSign}%)`,
      className: "text-down tabular-nums",
      ariaLabel: `총 납입액 대비 순손익 하락 -${absAmount}원, ${rateWithSign}%`,
    };
  }

  return {
    text: `▲ +₩${absAmount} (${rateWithSign}%)`,
    className: "text-up tabular-nums",
    ariaLabel: `총 납입액 대비 순손익 상승 +${absAmount}원, ${rateWithSign}%`,
  };
}

/**
 * 주어진 종목 목록에 합계 100%가 되도록 균등 배분한다.
 * 100개 이하 종목은 정수(%)로 배분하며, 100개 초과 시 소수점 2자리로 합계 100을 맞춘다.
 */
export function distributeWeightsEqually(symbols: readonly string[]): Record<string, number> {
  const count = symbols.length;
  if (count === 0) return {};

  if (count > 100) {
    const unit = Number((100 / count).toFixed(2));
    const result: Record<string, number> = {};
    let sum = 0;
    for (let i = 0; i < count - 1; i += 1) {
      result[symbols[i]] = unit;
      sum += unit;
    }
    result[symbols[count - 1]] = Number((100 - sum).toFixed(2));
    return result;
  }

  const base = Math.floor(100 / count);
  const remainder = 100 - base * count;
  return Object.fromEntries(
    symbols.map((symbol, index) => [symbol, index < remainder ? base + 1 : base]),
  );
}

/**
 * 0% 종목을 제외한 활성 종목들의 비중 합계가 100%가 되도록 정규화한다.
 * 이미 합계가 100%이면 기존 비율을 그대로 보존한다.
 */
export function normalizeRemainingWeights(
  items: ReadonlyArray<{ symbol: string; weight: number }>,
): Record<string, number> {
  const positiveItems = items.filter((item) => Number.isFinite(item.weight) && item.weight > 0);
  if (positiveItems.length === 0) return {};

  const sum = positiveItems.reduce((acc, item) => acc + item.weight, 0);
  if (Math.abs(sum - 100) <= WEIGHT_SUM_TOLERANCE) {
    return Object.fromEntries(positiveItems.map((item) => [item.symbol, item.weight]));
  }

  if (positiveItems.length > 100) {
    return distributeWeightsEqually(positiveItems.map((item) => item.symbol));
  }

  const scaled = positiveItems.map((item) => Math.max(1, Math.round((item.weight / sum) * 100)));
  let diff = 100 - scaled.reduce((acc, v) => acc + v, 0);

  if (diff !== 0) {
    // 가장 큰 비중 항목부터 잔여 오차를 보정하되 최소 1%를 보장한다.
    const indicesByWeight = scaled
      .map((val, idx) => ({ val, idx }))
      .sort((a, b) => b.val - a.val)
      .map((entry) => entry.idx);

    let cursor = 0;
    while (diff !== 0 && cursor < indicesByWeight.length * 10) {
      const idx = indicesByWeight[cursor % indicesByWeight.length];
      if (diff > 0) {
        scaled[idx] += 1;
        diff -= 1;
      } else if (scaled[idx] > 1) {
        scaled[idx] -= 1;
        diff += 1;
      }
      cursor += 1;
    }
  }

  return Object.fromEntries(positiveItems.map((item, idx) => [item.symbol, scaled[idx]]));
}

/**
 * 제외되지 않고 비중이 0보다 큰 종목만 백테스트 요청 payload로 구성한다.
 */
export function buildBacktestWeightsPayload(
  activeSymbols: readonly string[],
  weights: Record<string, number>,
): Record<string, number> {
  const entries: Array<[string, number]> = [];
  for (const symbol of activeSymbols) {
    const value = weights[symbol];
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      entries.push([symbol, value]);
    }
  }
  return Object.fromEntries(entries);
}
