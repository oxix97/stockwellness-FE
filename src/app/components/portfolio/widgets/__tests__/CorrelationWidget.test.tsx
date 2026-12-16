import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CorrelationWidget } from "../CorrelationWidget";

vi.mock("@/hooks/use-portfolio", () => ({
  usePortfolioCorrelation: () => ({
    data: { "0191M0": { "0191M0": 1, AAPL: 0.2 }, AAPL: { "0191M0": 0.2, AAPL: 1 } },
    isLoading: false,
    isError: false,
  }),
}));

it("상관관계 헤더는 회전된 한국·미국 종목명의 상단과 우측 여백을 확보한다", () => {
  render(<CorrelationWidget />);
  for (const ticker of ["0191M0", "AAPL"]) {
    const header = screen.getAllByText(ticker).find((node) => node.classList.contains("-rotate-45"));
    expect(header?.parentElement).toHaveClass("h-16", "justify-start");
    expect(header?.closest(".overflow-x-auto")).toHaveClass("pt-6", "pr-8");
  }
});
