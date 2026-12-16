import { screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test/test-utils";
import { Search } from "../Search";

const results = [
  { ticker: "005930", name: "삼성전자", sectorName: "전기·전자", marketType: "KOSPI", status: "ACTIVE" },
  { ticker: "0191M0", name: "미분류ETF", sectorName: "0000", marketType: "KOSPI", status: "ACTIVE" },
  { ticker: "111111", name: "거래정지종목", sectorName: "ETF", marketType: "KOSDAQ", status: "HALTED" },
  { ticker: "222222", name: "상폐종목", sectorName: "미분류", marketType: "KOSDAQ", status: "DELISTED" },
  { ticker: "333333", name: "다섯번째", sectorName: "금융", marketType: "KOSPI", status: "ACTIVE" },
];

vi.mock("@/hooks/use-search", () => ({
  useSearch: () => ({
    keyword: "삼성",
    setKeyword: vi.fn(),
    sectorCode: "",
    setSectorCode: vi.fn(),
    sectorName: "",
    setSectorName: vi.fn(),
    popular: { data: [], isLoading: false },
    history: { data: [], isLoading: false },
    autocomplete: {
      data: { pages: [{ content: results }] },
      isLoading: false,
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
    },
    deleteHistory: vi.fn(),
    clearHistory: vi.fn(),
  }),
}));

vi.mock("react-intersection-observer", () => ({
  useInView: () => ({ ref: vi.fn(), inView: false }),
}));

describe("Search results", () => {
  const renderSearch = () =>
    renderWithQuery(
      <MemoryRouter>
        <Search />
      </MemoryRouter>,
    );

  it("never renders the raw 'watchable' enum or raw 0000 sector codes", () => {
    renderSearch();

    expect(screen.queryByText("watchable")).not.toBeInTheDocument();
    expect(screen.queryByText("0000")).not.toBeInTheDocument();
    expect(screen.getByText("전기·전자")).toBeInTheDocument();
    expect(screen.getByText("ETF")).toBeInTheDocument();
    expect(screen.getAllByText("미분류")).toHaveLength(2);
  });

  it("shows Korean status badges only for abnormal states", () => {
    renderSearch();

    expect(screen.getByText("거래정지")).toBeInTheDocument();
    expect(screen.getByText("상장폐지")).toBeInTheDocument();
    expect(screen.queryByText("ACTIVE")).not.toBeInTheDocument();
  });

  it("does not inject empty ad divider rows when AdSense is not configured", () => {
    const { container } = renderSearch();

    expect(container.querySelectorAll("a[href^='/stock/']")).toHaveLength(results.length);
    expect(container.querySelector("ins.adsbygoogle")).toBeNull();
    // 광고 구분 행이 없으면 카드 컨테이너의 자식은 모두 종목 링크다.
    const list = container.querySelector("a[href^='/stock/']")!.parentElement!;
    expect(list.children).toHaveLength(results.length);
  });
});
