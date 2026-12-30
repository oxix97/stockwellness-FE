import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeWatchlistItems } from "@/test/fixtures";
import { renderWithQuery } from "@/test/test-utils";
import { WatchlistItemCard } from "../WatchlistItemCard";

const removeItem = vi.hoisted(() => ({ mutate: vi.fn() }));
vi.mock("@/hooks/use-watchlist", () => ({
  useWatchlist: () => ({ removeItem, updateItemNote: { mutate: vi.fn() } }),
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

describe("WatchlistItemCard 삭제 (#195)", () => {
  const confirm = vi.spyOn(window, "confirm");
  const renderCard = (isExpanded: boolean) =>
    renderWithQuery(
      <MemoryRouter>
        <WatchlistItemCard stock={makeWatchlistItems().items[0]} groupId={1} isLast isExpanded={isExpanded} onToggleExpand={vi.fn()} />
      </MemoryRouter>,
    );

  beforeEach(() => {
    removeItem.mutate.mockClear();
    confirm.mockReset();
  });

  it("스와이프 삭제는 확인을 취소하면 삭제하지 않고 승인하면 한 번 삭제한다", async () => {
    const user = userEvent.setup();
    renderCard(false);
    const swipeDelete = screen.getByText("삭제");

    confirm.mockReturnValue(false);
    await user.click(swipeDelete);
    expect(confirm).toHaveBeenCalledExactlyOnceWith("삼성전자 종목을 관심 그룹에서 삭제하시겠습니까?");
    expect(removeItem.mutate).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    await user.click(swipeDelete);
    expect(removeItem.mutate).toHaveBeenCalledExactlyOnceWith({ groupId: 1, ticker: "005930" }, expect.anything());
  });

  it("스와이프 삭제 버튼은 Tab 순서와 접근성 트리에 없다", async () => {
    const user = userEvent.setup();
    renderCard(false);

    expect(screen.queryByRole("button", { name: "삭제" })).not.toBeInTheDocument();
    await user.tab();
    expect(screen.getByRole("button", { name: /탭해 확장/ })).toHaveFocus();
    await user.tab();
    expect(document.body).toHaveFocus();
  });

  it("펼친 카드의 삭제는 키보드로 닿고 확인을 한 번만 띄운다", async () => {
    const user = userEvent.setup();
    confirm.mockReturnValue(true);
    renderCard(true);

    await user.tab();
    await user.tab();
    expect(screen.getByRole("button", { name: "삭제" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(confirm).toHaveBeenCalledOnce();
    expect(removeItem.mutate).toHaveBeenCalledOnce();
  });
});
