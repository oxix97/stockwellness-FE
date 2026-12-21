import { isAxiosError } from "axios";

/** BE P007(HTTP 503): AI 조언 기능 비활성화. 원시 서버 메시지 대신 이 문구를 보여준다. */
export const ADVICE_UNAVAILABLE_MESSAGE = "현재 AI 조언 기능을 사용할 수 없어요. 준비가 끝나면 다시 이용할 수 있습니다.";

const responseCode = (error: unknown): unknown =>
  isAxiosError(error) ? (error.response?.data as { code?: unknown } | undefined)?.code : undefined;

/** AI 조언 기능 비활성화(503 P007). 재시도해도 의미가 없다. */
export const isAdviceUnavailableError = (error: unknown): boolean =>
  isAxiosError(error) && (error.response?.status === 503 || responseCode(error) === "P007");

/** 최신 AI 조언 없음(404 G003). 새 조언 생성으로 이어진다. */
export const isAdviceNotFoundError = (error: unknown): boolean =>
  isAxiosError(error) && (error.response?.status === 404 || responseCode(error) === "G003");
