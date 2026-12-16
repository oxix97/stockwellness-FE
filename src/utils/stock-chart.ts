interface PriceSample {
  high: number;
  low: number;
  close: number;
  ma5?: number | null;
  ma20?: number | null;
  ma60?: number | null;
  benchmark?: number | null;
}

/** 가격·이동평균·환산 벤치마크는 같은 축에 표시하고 거래량은 제외한다. */
export function computeStockChartDomain(data: readonly PriceSample[]): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const point of data) {
    for (const price of [point.high, point.low, point.close, point.ma5, point.ma20, point.ma60, point.benchmark]) {
      if (price == null || !Number.isFinite(price)) continue;
      min = Math.min(min, price);
      max = Math.max(max, price);
    }
  }
  if (!Number.isFinite(min) || (min === 0 && max === 0)) return [0, 1];
  if (min === max) {
    const pad = Math.max(Math.abs(max) * 0.01, 1);
    return [min - pad, max + pad];
  }
  const pad = (max - min) * 0.08;
  return [Math.max(0, min - pad), max + pad];
}

export function prepareStockChart<T extends PriceSample & { open: number }>(data: readonly T[]) {
  const domain = computeStockChartDomain(data);
  const prices = data.flatMap(({ high, low }) => [high, low]).filter(Number.isFinite);
  const range = prices.length ? Math.max(...prices) - Math.min(...prices) : 0;
  const minBodyHeight = Math.max(range * 0.003, (domain[1] - domain[0]) * 0.012);
  const flatCount = data.filter(({ high, low }) => high === low).length;
  const showClose = data.length > 1
    && (flatCount / data.length >= 0.5 || range / Math.max(data[0].close, 1) < 0.02);

  // 누적 막대의 0원 베이스를 없애고 실제 OHLC와 표시용 범위를 구분한다.
  const bars = data.map((point) => {
    const low = Math.min(point.open, point.close);
    const body: [number, number] = [low, Math.max(point.open, point.close, low + minBodyHeight)];
    return { ...point, body };
  });
  return { domain, bars, showClose };
}

export const minVolumePixels = (volume: number): number => volume > 0 ? 2 : 0;
