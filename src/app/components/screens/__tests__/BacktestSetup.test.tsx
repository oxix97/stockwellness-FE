import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithQuery, setAuthState, clearAuthState } from "@/test/test-utils";
import { BacktestSetup } from "../BacktestSetup";
import { MemoryRouter } from "react-router";

const mockNavigate = vi.fn();

vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock("@/hooks/use-portfolio", () => ({
  usePortfolio: vi.fn(),
}));

import { usePortfolio } from "@/hooks/use-portfolio";

const mockUsePortfolio = usePortfolio as ReturnType<typeof vi.fn>;

describe("BacktestSetup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuthState({ portfolioId: "1" });
    mockUsePortfolio.mockReturnValue({
      holdings: {
        items: [{ symbol: "005930", name: "삼성전자", targetWeight: 100 }],
      },
      isLoading: false,
    });
  });

  afterEach(() => {
    clearAuthState();
  });

  it("기본 설정으로 시작하면 typed route state에 1Y와 KOSPI를 전달한다", () => {
    renderWithQuery(
      <MemoryRouter>
        <BacktestSetup />
      </MemoryRouter>,
    );

    expect(screen.getByRole("button", { name: /^KOSPI/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "시뮬레이션 시작하기" }));

    expect(mockNavigate).toHaveBeenCalledWith("/backtest/result", {
      state: expect.objectContaining({
        strategy: "LUMP_SUM",
        amount: 10_000_000,
        primaryBenchmark: "KOSPI",
        period: "1Y",
        rebalancingPeriod: "NONE",
        dividendReinvested: true,
        weights: { "005930": 100 },
      }),
    });
  });

  it("KOSDAQ와 S&P500을 선택할 수 있다", () => {
    renderWithQuery(
      <MemoryRouter>
        <BacktestSetup />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /^KOSDAQ/ }));
    expect(screen.getByRole("button", { name: /^KOSDAQ/ })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: /^S&P500/ }));
    expect(screen.getByRole("button", { name: /^S&P500/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("0원 또는 음수 금액은 제출할 수 없다", () => {
    renderWithQuery(
      <MemoryRouter>
        <BacktestSetup />
      </MemoryRouter>,
    );
    const amountInput = screen.getByLabelText("초기 투자금액");
    const startButton = screen.getByRole("button", { name: "시뮬레이션 시작하기" });

    fireEvent.change(amountInput, { target: { value: "0" } });
    expect(startButton).toBeDisabled();
    expect(screen.getByText("투자 금액은 1원 이상 입력해주세요.")).toBeInTheDocument();

    fireEvent.change(amountInput, { target: { value: "-1" } });
    expect(startButton).toBeDisabled();
  });

  it("배당금 재투자 스위치를 끄면 dividendReinvested false를 전달한다", () => {
    renderWithQuery(
      <MemoryRouter>
        <BacktestSetup />
      </MemoryRouter>,
    );

    const toggle = screen.getByRole("switch", { name: "배당금 재투자" });
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("button", { name: "시뮬레이션 시작하기" }));

    expect(mockNavigate).toHaveBeenCalledWith("/backtest/result", {
      state: expect.objectContaining({
        dividendReinvested: false,
      }),
    });
  });

  it("개별 종목 비중이 0%이면 합계가 100%여도 백테스트를 시작할 수 없다", () => {
    mockUsePortfolio.mockReturnValue({
      holdings: {
        items: [
          { symbol: "005930", name: "삼성전자", targetWeight: 100 },
          { symbol: "000660", name: "SK하이닉스", targetWeight: 0 },
        ],
      },
      isLoading: false,
    });

    renderWithQuery(
      <MemoryRouter>
        <BacktestSetup />
      </MemoryRouter>,
    );

    const startButton = screen.getByRole("button", { name: "시뮬레이션 시작하기" });
    expect(startButton).toBeDisabled();
    expect(
      screen.getByText("모든 종목의 비중은 0%보다 커야 합니다. 0% 종목의 비중을 조정해주세요."),
    ).toBeInTheDocument();

    fireEvent.click(startButton);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("비중 합계가 99.6%처럼 정확히 100%가 아니면 백테스트를 시작할 수 없다", () => {
    mockUsePortfolio.mockReturnValue({
      holdings: {
        items: [
          { symbol: "005930", name: "삼성전자", targetWeight: 50 },
          { symbol: "000660", name: "SK하이닉스", targetWeight: 49.6 },
        ],
      },
      isLoading: false,
    });

    renderWithQuery(
      <MemoryRouter>
        <BacktestSetup />
      </MemoryRouter>,
    );

    expect(screen.getByText("합계 99.6%")).toBeInTheDocument();
    const startButton = screen.getByRole("button", { name: "시뮬레이션 시작하기" });
    expect(startButton).toBeDisabled();
    expect(
      screen.getByText("비중 합계를 정확히 100%에 맞춰야 백테스트를 시작할 수 있습니다."),
    ).toBeInTheDocument();

    fireEvent.click(startButton);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("targetWeight 0% 종목이 있으면 인라인 경고 배너와 해당 종목 강조 배지, 즉시 조정 버튼을 표시한다", () => {
    mockUsePortfolio.mockReturnValue({
      holdings: {
        items: [
          { symbol: "005930", name: "삼성전자", targetWeight: 60 },
          { symbol: "000660", name: "SK하이닉스", targetWeight: 40 },
          { symbol: "035420", name: "NAVER", targetWeight: 0 },
        ],
      },
      isLoading: false,
    });

    renderWithQuery(
      <MemoryRouter>
        <BacktestSetup />
      </MemoryRouter>,
    );

    const alerts = screen.getAllByRole("alert");
    expect(alerts.some((el) => el.textContent?.includes("NAVER") && el.textContent?.includes("0%"))).toBe(true);
    expect(screen.getByText("비중 0% · 조정 필요")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "균등 배분" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "0% 종목 제외" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "시뮬레이션 시작하기" })).toBeDisabled();
  });

  it("균등 배분 클릭 시 3개 종목을 34/33/33%(합계 100%)로 배분하고 즉시 실행 가능 상태가 된다", () => {
    mockUsePortfolio.mockReturnValue({
      holdings: {
        items: [
          { symbol: "005930", name: "삼성전자", targetWeight: 60 },
          { symbol: "000660", name: "SK하이닉스", targetWeight: 40 },
          { symbol: "035420", name: "NAVER", targetWeight: 0 },
        ],
      },
      isLoading: false,
    });

    renderWithQuery(
      <MemoryRouter>
        <BacktestSetup />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "균등 배분" }));

    expect(screen.getByText("합계 100%")).toBeInTheDocument();
    const startButton = screen.getByRole("button", { name: "시뮬레이션 시작하기" });
    expect(startButton).toBeEnabled();

    fireEvent.click(startButton);
    expect(mockNavigate).toHaveBeenCalledWith("/backtest/result", {
      state: expect.objectContaining({
        weights: { "005930": 34, "000660": 33, "035420": 33 },
      }),
    });
  });

  it("0% 종목 제외 클릭 시 0% 종목을 제외하고 남은 양수 비중으로 실행 요청을 보낸다", () => {
    mockUsePortfolio.mockReturnValue({
      holdings: {
        items: [
          { symbol: "005930", name: "삼성전자", targetWeight: 60 },
          { symbol: "000660", name: "SK하이닉스", targetWeight: 40 },
          { symbol: "035420", name: "NAVER", targetWeight: 0 },
        ],
      },
      isLoading: false,
    });

    renderWithQuery(
      <MemoryRouter>
        <BacktestSetup />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "0% 종목 제외" }));

    expect(screen.getByText("시뮬레이션 제외됨")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "NAVER 시뮬레이션에 다시 포함" })).toBeInTheDocument();
    const startButton = screen.getByRole("button", { name: "시뮬레이션 시작하기" });
    expect(startButton).toBeEnabled();

    fireEvent.click(startButton);
    expect(mockNavigate).toHaveBeenCalledWith("/backtest/result", {
      state: expect.objectContaining({
        weights: { "005930": 60, "000660": 40 },
      }),
    });
  });

  it("제외된 종목을 다시 포함하면 0% 상태로 복원되고 재조정이 필요함을 안내한다", () => {
    mockUsePortfolio.mockReturnValue({
      holdings: {
        items: [
          { symbol: "005930", name: "삼성전자", targetWeight: 60 },
          { symbol: "000660", name: "SK하이닉스", targetWeight: 40 },
          { symbol: "035420", name: "NAVER", targetWeight: 0 },
        ],
      },
      isLoading: false,
    });

    renderWithQuery(
      <MemoryRouter>
        <BacktestSetup />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "0% 종목 제외" }));
    expect(screen.getByRole("button", { name: "시뮬레이션 시작하기" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "NAVER 시뮬레이션에 다시 포함" }));
    expect(screen.getByText("비중 0% · 조정 필요")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "시뮬레이션 시작하기" })).toBeDisabled();
  });

  it("남은 양수 종목 합계가 100%가 아닐 때 0% 종목 제외를 누르면 남은 종목을 합계 100%로 정규화한다", () => {
    mockUsePortfolio.mockReturnValue({
      holdings: {
        items: [
          { symbol: "005930", name: "삼성전자", targetWeight: 30 },
          { symbol: "000660", name: "SK하이닉스", targetWeight: 30 },
          { symbol: "035420", name: "NAVER", targetWeight: 0 },
        ],
      },
      isLoading: false,
    });

    renderWithQuery(
      <MemoryRouter>
        <BacktestSetup />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "0% 종목 제외" }));

    expect(screen.getByText("합계 100%")).toBeInTheDocument();
    const startButton = screen.getByRole("button", { name: "시뮬레이션 시작하기" });
    expect(startButton).toBeEnabled();

    fireEvent.click(startButton);
    expect(mockNavigate).toHaveBeenCalledWith("/backtest/result", {
      state: expect.objectContaining({
        weights: { "005930": 50, "000660": 50 },
      }),
    });
  });
});
