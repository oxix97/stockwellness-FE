import { describe, expect, it } from "vitest";
import { computeStockChartDomain, minVolumePixels, prepareStockChart } from "../stock-chart";

const flat = (close: number) => ({ open: close, high: close, low: close, close });

describe("종목 차트", () => {
  it("0191M0: 벤치마크 하락을 포함하면서도 0원 누적 베이스로 축을 확장하지 않는다", () => {
    const benchmark = 100_800 * (1 - 0.2462);
    const data = [flat(100_800), { ...flat(101_675), benchmark, ma5: null }];
    const { domain: [min, max], bars, showClose } = prepareStockChart(data);
    expect(min).toBeGreaterThan(70_000);
    expect(min).toBeLessThan(benchmark);
    expect(max).toBeGreaterThan(101_675);
    expect(showClose).toBe(true);
    expect(bars[0].body[1] - bars[0].body[0]).toBeCloseTo((max - min) * 0.012);
    expect(bars[0].close).toBe(100_800);
  });

  it("빈 데이터·0원·고정가·이동평균을 구분한다", () => {
    expect(computeStockChartDomain([])).toEqual([0, 1]);
    expect(computeStockChartDomain([flat(0)])).toEqual([0, 1]);
    expect(computeStockChartDomain([flat(500)])).toEqual([495, 505]);
    expect(computeStockChartDomain([{ ...flat(150), ma5: NaN, ma20: 100, ma60: 200 }])).toEqual([92, 208]);
    expect(prepareStockChart([flat(0)]).showClose).toBe(false);
  });

  it("일반 종목은 종가선을 덧그리지 않고 2% 미만의 좁은 시세에서는 표시한다", () => {
    const candle = { ...flat(100), low: 99, high: 100 };
    expect(prepareStockChart([candle, { ...candle, high: 115 }]).showClose).toBe(false);
    expect(prepareStockChart([candle, candle]).showClose).toBe(true);
  });

  it("거래량 0은 그리지 않고 양수에만 최소 2px를 적용한다", () => {
    expect([0, 1, 27, 5_000].map(minVolumePixels)).toEqual([0, 2, 2, 2]);
  });
});
