import { screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { makeWatchlistItems } from "@/test/fixtures";
import { renderWithQuery } from "@/test/test-utils";
import { WatchlistItemCard } from "../WatchlistItemCard";

vi.mock("@/hooks/use-watchlist", () => ({
  useWatchlist: () => ({ removeItem: { mutate: vi.fn() }, updateItemNote: { mutate: vi.fn() } }),
}));

describe("WatchlistItemCard", () => {
  it.each([
    { rsi: null, rsiStatus: "데이터 없음", label: "RSI 없음" },
    { rsi: null, rsiStatus: "NEUTRAL", label: "RSI 없음" },
    { rsi: Number.NaN, rsiStatus: "OVERBOUGHT", label: "RSI 없음" },
    { rsi: 52, rsiStatus: "", label: "RSI 없음" },
    { rsi: 52, rsiStatus: "UNKNOWN", label: "RSI 없음" },
    { rsi: 52, rsiStatus: "NEUTRAL", label: "중립" },
    { rsi: 75, rsiStatus: " overbought ", label: "과매수" },
    { rsi: 25, rsiStatus: "OVERSOLD", label: "과매도" },
    { rsi: 0, rsiStatus: "과매도", label: "과매도" },
  ])("$rsiStatus / $rsi → $label", ({ rsi, rsiStatus, label }) => {
    const stock = { ...makeWatchlistItems().items[0], rsi, rsiStatus };
    renderWithQuery(
      <MemoryRouter>
        <WatchlistItemCard stock={stock} groupId={1} isLast isExpanded={false} onToggleExpand={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByText(label)).toBeInTheDocument();
    if (label !== "중립") expect(screen.queryByText("중립")).not.toBeInTheDocument();
    expect(screen.getByText("탭해 확장")).toHaveClass("shrink-0", "whitespace-nowrap");
  });
});
