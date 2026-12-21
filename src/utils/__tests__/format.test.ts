import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatKoreanDate,
  formatKstDateTime,
  formatNullableMetric,
  formatSectorName,
  formatSignedCurrency,
  formatSignedNumber,
  formatSignedPercent,
  parseServerTimestamp,
} from "../format";

describe("signed value formatters", () => {
  it("formats signed percent values with Korean market arrows", () => {
    expect(formatSignedPercent(1.24)).toBe("▲ 1.24%");
    expect(formatSignedPercent(-0.82)).toBe("▼ 0.82%");
    expect(formatSignedPercent(0)).toBe("0.00%");
    expect(formatSignedPercent(null)).toBe("0.00%");
    expect(formatSignedPercent(Number.NaN)).toBe("0.00%");
  });

  it("formats signed currency values with won text units", () => {
    expect(formatSignedCurrency(12500)).toBe("12,500 원");
    expect(formatSignedCurrency(-8100)).toBe("8,100 원");
    expect(formatSignedCurrency(0)).toBe("0 원");
  });

  it("can omit arrows and signs when a compact context needs plain numbers", () => {
    expect(formatSignedPercent(12.3, { showArrow: false, showSign: false })).toBe("12.30%");
    expect(formatSignedNumber(-1234, { showArrow: false, showSign: false })).toBe("1,234");
  });
});

describe("Korean date and KST formatters", () => {
  it("formatDate renders Korean month/day without UTC shifting", () => {
    expect(formatDate("2026-03-17")).toBe("3월 17일");
    expect(formatDate("2026-11-17")).toBe("11월 17일");
    expect(formatDate("2026-03-17")).not.toMatch(/Mar|Nov/);
  });

  it("formatKoreanDate renders YYYY.MM.DD in KST", () => {
    expect(formatKoreanDate("2026-03-17")).toBe("2026.03.17");
    expect(formatKoreanDate("2026-03-17T03:29:34.906493")).toBe("2026.03.17");
    expect(formatKoreanDate("2026-03-16T20:00:00")).toBe("2026.03.17");
    expect(formatKoreanDate(null)).toBeNull();
    expect(formatKoreanDate("not-a-date")).toBeNull();
  });

  it("parseServerTimestamp treats naive strings as UTC and honors explicit offsets", () => {
    expect(parseServerTimestamp("2026-12-16T03:59:07.011180388")?.toISOString()).toBe(
      "2026-12-16T03:59:07.011Z",
    );
    expect(parseServerTimestamp("2026-12-16 03:59:07")?.toISOString()).toBe("2026-12-16T03:59:07.000Z");
    expect(parseServerTimestamp("2026-12-16T12:59:05+09:00")?.toISOString()).toBe(
      "2026-12-16T03:59:05.000Z",
    );
    expect(parseServerTimestamp("2026-12-16T03:59:05Z")?.toISOString()).toBe("2026-12-16T03:59:05.000Z");
    expect(parseServerTimestamp("garbage")).toBeNull();
  });

  it("formatKstDateTime formats every server timestamp shape as the same KST time", () => {
    expect(formatKstDateTime("2026-12-16T03:59:07.011180388")).toBe("2026.12.16 12:59");
    expect(formatKstDateTime("2026-12-16T03:59:07Z")).toBe("2026.12.16 12:59");
    expect(formatKstDateTime("2026-12-16T12:59:07+09:00")).toBe("2026.12.16 12:59");
    expect(formatKstDateTime("2026-12-16T12:59:05+0900")).toBe("2026.12.16 12:59");
    expect(formatKstDateTime("2026-12-15T15:05:00")).toBe("2026.12.16 00:05");
    expect(formatKstDateTime("invalid")).toBeNull();
    expect(formatKstDateTime(null)).toBeNull();
  });
});

describe("formatSectorName", () => {
  it("maps blank, zero-only and raw 4-digit codes to 미분류", () => {
    expect(formatSectorName("0000")).toBe("미분류");
    expect(formatSectorName("0")).toBe("미분류");
    expect(formatSectorName("")).toBe("미분류");
    expect(formatSectorName("   ")).toBe("미분류");
    expect(formatSectorName(null)).toBe("미분류");
    expect(formatSectorName(undefined)).toBe("미분류");
    expect(formatSectorName("1234")).toBe("미분류");
  });

  it("passes normalized labels through", () => {
    expect(formatSectorName("전기·전자")).toBe("전기·전자");
    expect(formatSectorName(" ETF ")).toBe("ETF");
    expect(formatSectorName("ETN")).toBe("ETN");
    expect(formatSectorName("미분류")).toBe("미분류");
    expect(formatSectorName("IT 서비스")).toBe("IT 서비스");
  });
});

describe("formatNullableMetric", () => {
  // 건강 진단(DiagnosisResponse) mdd·relativeMdd·sharpeRatio·alpha는 미산출 시 null이다.
  it("미산출(null·undefined·비유한수)은 0으로 바꾸지 않고 '—'로 표시한다", () => {
    expect(formatNullableMetric(null, 2)).toBe("—");
    expect(formatNullableMetric(undefined, 2)).toBe("—");
    expect(formatNullableMetric(Number.NaN, 2)).toBe("—");
    expect(formatNullableMetric(Number.POSITIVE_INFINITY, 1, "%")).toBe("—");
  });

  it("실제 0은 0으로 표시하고 -0을 음수로 보이지 않게 한다", () => {
    expect(formatNullableMetric(0, 2)).toBe("0.00");
    expect(formatNullableMetric(-0, 1, "%")).toBe("0.0%");
  });

  it("음수와 양수는 부호를 유지하고 정밀도·단위를 붙인다", () => {
    expect(formatNullableMetric(-0.45, 2)).toBe("-0.45");
    expect(formatNullableMetric(-12.34, 1, "%")).toBe("-12.3%");
    expect(formatNullableMetric(1.2, 2)).toBe("1.20");
  });
});
