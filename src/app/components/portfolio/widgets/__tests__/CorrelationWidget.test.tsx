import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CorrelationMatrix } from "@/types/api";
import { CorrelationWidget } from "../CorrelationWidget";

const mockUseCorrelation = vi.fn();

vi.mock("@/hooks/use-portfolio", () => ({
  usePortfolioCorrelation: () => mockUseCorrelation(),
}));

const NUMERIC: CorrelationMatrix = {
  "0191M0": { "0191M0": 1, AAPL: 0.2 },
  AAPL: { "0191M0": 0.2, AAPL: 1 },
};

const PARTIAL: CorrelationMatrix = {
  AAPL: { AAPL: 1, MSFT: 0, TLT: -0.45, NEW: null },
  MSFT: { AAPL: 0, MSFT: 1, TLT: 0.2, NEW: null },
  TLT: { AAPL: -0.45, MSFT: 0.2, TLT: 1, NEW: null },
  NEW: { AAPL: null, MSFT: null, TLT: null, NEW: 1 },
};

const ALL_NULL: CorrelationMatrix = {
  AAPL: { AAPL: 1, NEW: null },
  NEW: { AAPL: null, NEW: 1 },
};

function renderWith(matrix: CorrelationMatrix) {
  mockUseCorrelation.mockReturnValue({ data: matrix, isLoading: false, isError: false });
  return render(<CorrelationWidget />);
}

describe("CorrelationWidget", () => {
  beforeEach(() => {
    mockUseCorrelation.mockReset();
  });

  it("상관관계 헤더는 회전된 한국·미국 종목명의 상단과 우측 여백을 확보한다", () => {
    renderWith(NUMERIC);
    for (const ticker of ["0191M0", "AAPL"]) {
      const header = screen.getAllByText(ticker).find((node) => node.classList.contains("-rotate-45"));
      expect(header?.parentElement).toHaveClass("h-16", "justify-start");
      expect(header?.closest(".overflow-x-auto")).toHaveClass("pt-6", "pr-8");
    }
  });

  it("일부 종목쌍만 null이면 그 셀만 '—'로 표시하고 0.00·음수와 구분한다", () => {
    renderWith(PARTIAL);

    const missing = screen.getAllByRole("img", { name: /상관계수 계산 불가/ });
    expect(missing).toHaveLength(6);
    for (const cell of missing) {
      expect(cell).toHaveTextContent("—");
      expect(cell.style.backgroundColor).toBe("");
      expect(cell).toHaveClass("border-dashed");
    }

    const zero = screen.getByRole("img", { name: "AAPL · MSFT 상관계수 0.00" });
    expect(zero).toHaveTextContent("0.00");
    expect(zero).toHaveStyle({ backgroundColor: "var(--color-secondary)" });
    expect(screen.getByRole("img", { name: "AAPL · TLT 상관계수 -0.45" })).toHaveTextContent("-0.45");

    expect(
      screen.getByText("3개 종목쌍은 공통 거래일 데이터가 부족해 계산할 수 없습니다(—)."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("모든 종목쌍의 공통 거래일 데이터가 부족해 상관계수를 계산할 수 없습니다."),
    ).not.toBeInTheDocument();
    expect(screen.getByText("— 계산 불가 (데이터 부족)")).toBeInTheDocument();
  });

  it("모든 종목쌍이 null이면 전체 계산 불가 안내를 표시하고 0.00을 그리지 않는다", () => {
    renderWith(ALL_NULL);

    expect(screen.getAllByRole("img", { name: /상관계수 계산 불가/ })).toHaveLength(2);
    expect(screen.getAllByText("1.0")).toHaveLength(2);
    expect(screen.queryByText("0.00")).not.toBeInTheDocument();
    expect(
      screen.getByText("모든 종목쌍의 공통 거래일 데이터가 부족해 상관계수를 계산할 수 없습니다."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/개 종목쌍은/)).not.toBeInTheDocument();
  });

  it("null이 없으면 계산 불가 안내와 범례를 표시하지 않는다", () => {
    renderWith(NUMERIC);

    expect(screen.queryByText("— 계산 불가 (데이터 부족)")).not.toBeInTheDocument();
    expect(screen.queryByText(/공통 거래일 데이터가 부족해/)).not.toBeInTheDocument();
    expect(screen.queryAllByRole("img", { name: /계산 불가/ })).toHaveLength(0);
  });

  it("행렬 키가 빠진 셀도 0이 아니라 계산 불가로 표시한다", () => {
    // B 행에서 A 키가 빠짐: A-B 쌍만 계산 불가(3쌍 중 1쌍)
    renderWith({
      A: { A: 1, B: 0.3, C: 0.2 },
      B: { B: 1, C: 0.1 },
      C: { A: 0.2, B: 0.1, C: 1 },
    });

    expect(screen.getByRole("img", { name: "B · A 상관계수 계산 불가 (데이터 부족)" })).toHaveTextContent("—");
    expect(screen.getByRole("img", { name: "A · B 상관계수 0.30" })).toBeInTheDocument();
    expect(
      screen.getByText("1개 종목쌍은 공통 거래일 데이터가 부족해 계산할 수 없습니다(—)."),
    ).toBeInTheDocument();
  });

  it("종목이 1개면 전체 계산 불가 안내를 표시하지 않는다", () => {
    renderWith({ AAPL: { AAPL: 1 } });

    expect(screen.queryByText(/공통 거래일 데이터가 부족해/)).not.toBeInTheDocument();
  });

  it("EOD 종가 기준임을 표시하고 실시간 표현을 쓰지 않는다", () => {
    const { container } = renderWith(PARTIAL);

    expect(screen.getByText("종가(EOD) 일간 수익률 기준")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/실시간|현재가|오늘/);
  });
});
