export type AdUnitType = "home-in-feed" | "search-in-feed" | "detail-in-article";

const ENV_SLOT_KEYS: Record<AdUnitType, string> = {
  "home-in-feed": "VITE_ADSENSE_SLOT_HOME_IN_FEED",
  "search-in-feed": "VITE_ADSENSE_SLOT_SEARCH_IN_FEED",
  "detail-in-article": "VITE_ADSENSE_SLOT_DETAIL_IN_ARTICLE",
};

const CLIENT_ID_PATTERN = /^ca-pub-\d{16}$/;
const SLOT_ID_PATTERN = /^\d{8,}$/;
const DUMMY_SLOT_IDS = new Set(["1111111111", "2222222222", "3333333333"]);

const readEnv = (key: string): string => {
  const value = (import.meta.env as Record<string, string | boolean | undefined>)[key];
  return typeof value === "string" ? value.trim() : "";
};

export const ADSENSE_CONFIG = {
  get clientId(): string {
    return readEnv("VITE_ADSENSE_CLIENT_ID");
  },
  get isDevelopment(): boolean {
    return Boolean(import.meta.env.DEV);
  },
  get showPlaceholder(): boolean {
    return readEnv("VITE_SHOW_AD_PLACEHOLDER") === "true";
  },
};

export const getAdSlotId = (type: AdUnitType): string => readEnv(ENV_SLOT_KEYS[type]);

/**
 * 실제 발급된 client/slot ID가 모두 설정된 경우에만 광고를 노출한다.
 * 미설정/자리표시자 값이면 광고 영역(빈 공백)을 렌더링하지 않는다.
 */
export const isAdSenseEnabled = (type: AdUnitType): boolean => {
  const slotId = getAdSlotId(type);
  return CLIENT_ID_PATTERN.test(ADSENSE_CONFIG.clientId) && SLOT_ID_PATTERN.test(slotId) && !DUMMY_SLOT_IDS.has(slotId);
};
