export const formatCurrency = (value: number | null | undefined): string => {
  if (value === null || value === undefined || isNaN(Number(value))) return '0';
  return value.toLocaleString('ko-KR');
};

export type SignedFormatOptions = {
  showArrow?: boolean;
  showSign?: boolean;
  fractionDigits?: number;
};

export const toFiniteNumber = (value: number | string | null | undefined): number => {
  if (value === null || value === undefined) return 0;
  const num = typeof value === 'string' ? parseFloat(value) : value;
  return Number.isFinite(num) ? num : 0;
};

export const formatSignedPercent = (
  value: number | string | null | undefined,
  options: SignedFormatOptions = {},
): string => {
  const { showArrow = true, showSign = false, fractionDigits = 2 } = options;
  const num = toFiniteNumber(value);

  if (Math.abs(num) < 0.0001) return '0.00%';

  const arrow = showArrow ? (num > 0 ? '▲ ' : '▼ ') : '';
  const sign = showSign ? (num > 0 ? '+' : '-') : '';
  return `${arrow}${sign}${Math.abs(num).toFixed(fractionDigits)}%`;
};

export const formatPercent = (value: number | string | null | undefined): string => {
  return formatSignedPercent(value);
};

export const formatSignedCurrency = (
  value: number | string | null | undefined,
  options: SignedFormatOptions = {},
): string => {
  const { showArrow = false, showSign = false } = options;
  const amount = toFiniteNumber(value);

  if (Math.abs(amount) < 0.0001) return '0 원';

  const arrow = showArrow ? (amount > 0 ? '▲ ' : '▼ ') : '';
  const sign = showSign ? (amount > 0 ? '+' : '-') : '';
  return `${arrow}${sign}${formatCurrency(Math.abs(amount))} 원`;
};

export const formatSignedNumber = (
  value: number | string | null | undefined,
  options: SignedFormatOptions = {},
): string => {
  const { showArrow = true, showSign = false, fractionDigits = 0 } = options;
  const num = toFiniteNumber(value);

  if (Math.abs(num) < 0.0001) return fractionDigits > 0 ? num.toFixed(fractionDigits) : '0';

  const arrow = showArrow ? (num > 0 ? '▲ ' : '▼ ') : '';
  const sign = showSign ? (num > 0 ? '+' : '-') : '';
  return `${arrow}${sign}${Math.abs(num).toLocaleString('ko-KR', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })}`;
};

/**
 * 미산출 가능 지표(MDD, Sharpe, Alpha 등)를 표시한다.
 * null·undefined·비유한수는 0으로 바꾸지 않고 "—", 실제 0은 0, 음수는 부호를 유지한다.
 */
export const formatNullableMetric = (
  value: number | null | undefined,
  fractionDigits: number,
  unit = '',
): string => {
  if (value == null || !Number.isFinite(value)) return '—';
  const normalized = value === 0 ? 0 : value;
  return `${normalized.toFixed(fractionDigits)}${unit}`;
};

const KST_TIME_ZONE = "Asia/Seoul";
const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const NAIVE_TIMESTAMP_PATTERN = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2})(?:\.(\d+))?)?$/;
const OFFSET_TIMESTAMP_PATTERN = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)$/i;

/**
 * 서버 타임스탬프를 Date로 파싱한다.
 * 오프셋(Z, +09:00)이 없는 문자열(Java LocalDateTime)은 UTC로 간주한다.
 */
export const parseServerTimestamp = (value: string | Date | null | undefined): Date | null => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

  const text = value.trim();
  let iso: string | null = null;

  const naive = NAIVE_TIMESTAMP_PATTERN.exec(text);
  if (naive) {
    const [, day, hm, sec = "00", frac = ""] = naive;
    iso = `${day}T${hm}:${sec}${frac ? `.${frac.slice(0, 3).padEnd(3, "0")}` : ""}Z`;
  } else {
    const zoned = OFFSET_TIMESTAMP_PATTERN.exec(text);
    if (zoned) {
      const [, day, time, frac = "", zone] = zoned;
      const hms = time.length === 5 ? `${time}:00` : time;
      let offset = zone.toUpperCase();
      if (offset !== "Z") {
        const digits = offset.slice(1).replace(":", "");
        offset = `${offset[0]}${digits.slice(0, 2)}:${digits.slice(2, 4) || "00"}`;
      }
      iso = `${day}T${hms}${frac ? `.${frac.slice(0, 3).padEnd(3, "0")}` : ""}${offset}`;
    }
  }

  if (!iso) return null;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const kstParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: KST_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const hour = pick("hour") === "24" ? "00" : pick("hour");
  return { year: pick("year"), month: pick("month"), day: pick("day"), hour, minute: pick("minute") };
};

const extractDateParts = (
  value: string | Date | null | undefined,
): { year: string; month: string; day: string } | null => {
  if (typeof value === "string") {
    const dateOnly = DATE_ONLY_PATTERN.exec(value.trim());
    if (dateOnly) return { year: dateOnly[1], month: dateOnly[2], day: dateOnly[3] };
  }
  const parsed = parseServerTimestamp(value);
  if (!parsed) return null;
  const { year, month, day } = kstParts(parsed);
  return { year, month, day };
};

/** `YYYY.MM.DD` (KST). 파싱 불가/누락 시 null. */
export const formatKoreanDate = (date: string | Date | null | undefined): string | null => {
  const parts = extractDateParts(date);
  return parts ? `${parts.year}.${parts.month}.${parts.day}` : null;
};

/** `M월 D일` (KST). 파싱 불가 시 `—`. */
export const formatDate = (date: string | Date): string => {
  const parts = extractDateParts(date);
  return parts ? `${Number(parts.month)}월 ${Number(parts.day)}일` : "—";
};

/** `YYYY.MM.DD HH:mm` (Asia/Seoul). 파싱 불가/누락 시 null. */
export const formatKstDateTime = (value: string | Date | null | undefined): string | null => {
  const parsed = parseServerTimestamp(value);
  if (!parsed) return null;
  const { year, month, day, hour, minute } = kstParts(parsed);
  return `${year}.${month}.${day} ${hour}:${minute}`;
};

/** 빈 값, `0000`류 원시 코드, 4자리 숫자 코드는 `미분류`로 표시한다. */
export const formatSectorName = (
  sectorName: string | null | undefined,
  fallback = "미분류",
): string => {
  const trimmed = sectorName?.trim() ?? "";
  if (!trimmed || /^0+$/.test(trimmed) || /^\d{4}$/.test(trimmed)) return fallback;
  return trimmed;
};
