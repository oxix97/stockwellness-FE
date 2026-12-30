import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures/mock-only-test";

const item = {
  ticker: "005930", name: "삼성전자", currentPrice: 75_000, fluctuationRate: 1.2,
  rsi: 55, rsiStatus: "NEUTRAL", note: "합성 메모", aiInsight: "",
};
const ITEM_PATH = `/watchlist/groups/1/items/${item.ticker}`;

/** 관심종목 화면을 열어 진입 전환이 끝나기를 기다리고, 나간 DELETE 요청 경로를 담는 배열을 돌려준다. */
async function openWatchlist(page: Page) {
  const deletes: string[] = [];
  await page.addInitScript(() => {
    const state = {
      memberId: 9001, email: "mock@example.test", nickname: "합성 사용자", portfolioId: "1",
      accessToken: "synthetic-token", refreshToken: "synthetic-refresh", joinedDate: "2026-03-17T03:29:34", sessionEpoch: 1,
    };
    localStorage.setItem("auth-storage", JSON.stringify({ state, version: 0 }));
  });
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname.slice("/api/v1".length);
    const method = route.request().method();
    const items = deletes.length ? [] : [item];
    if (method === "DELETE" && path === ITEM_PATH) {
      deletes.push(path);
      return route.fulfill({ json: { success: true, data: null } });
    }
    if (method === "GET" && path === "/members/me") {
      return route.fulfill({ json: { success: true, data: { memberId: 9001, nickname: "합성 사용자", createdAt: "2026-03-17T03:29:34" } } });
    }
    if (method === "GET" && path === "/watchlist/groups") {
      return route.fulfill({ json: { success: true, data: [{ id: 1, name: "관심 1", itemCount: items.length }] } });
    }
    if (method === "GET" && path === "/watchlist/groups/1/items") {
      return route.fulfill({ json: { success: true, data: { groupName: "관심 1", items } } });
    }
    // 미등록 API는 mock-only-test의 차단기로 넘긴다.
    return route.fallback();
  });
  await page.goto("/watchlist");
  const card = page.getByRole("button", { name: /삼성전자.*탭해 확장/ });
  await expect(card).toBeVisible();
  // 진입 전환 중에는 조상의 transform 때문에 fixed인 '빠른 종목 추가' 버튼이 카드 위에 놓여 탭을 가로챈다.
  await expect.poll(() => card.evaluate((el) => {
    for (let node: Element | null = el; node; node = node.parentElement) {
      const { opacity, transform } = getComputedStyle(node);
      if (opacity !== "1" || transform !== "none") return "전환 중";
    }
    return "전환 끝";
  })).toBe("전환 끝");
  return deletes;
}

/** 접근성 트리에서 빠진 버튼이라 role이 아닌 CSS로 찾는다. 카드를 펼치기 전에는 하나뿐이다. */
const swipeDelete = (page: Page) => page.locator("button", { hasText: /^삭제$/ });

test.describe("#195 관심종목 카드 삭제 390×844 터치", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });

  test("밀지 않은 카드에서 삭제 버튼 자리를 탭하면 삭제되지 않고 카드가 펼쳐진다", async ({ page }) => {
    const deletes = await openWatchlist(page);
    const rect = (await swipeDelete(page).boundingBox())!;

    // locator.tap()은 가려진 버튼을 거부하므로 사용자의 손가락처럼 좌표를 탭한다.
    await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);

    const expanded = page.getByRole("button", { name: /삼성전자.*열림/ });
    await expect.poll(async () => ({ expanded: await expanded.isVisible(), deletes })).toEqual({ expanded: true, deletes: [] });
  });

  test("카드를 밀어 나온 삭제는 확인 창을 거치고, 승인할 때만 한 번 삭제된다", async ({ page }) => {
    const deletes = await openWatchlist(page);
    const card = page.getByRole("button", { name: /삼성전자.*탭해 확장/ });
    const rect = (await card.boundingBox())!;
    const y = rect.y + rect.height / 2;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 260, y }] });
    for (let moved = 10; moved <= 120; moved += 10) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 260 - moved, y }] });
      await page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(async () => Math.round((await card.boundingBox())!.x - rect.x)).toBe(-80);

    const messages: string[] = [];
    page.once("dialog", (dialog) => { messages.push(dialog.message()); void dialog.dismiss(); });
    await swipeDelete(page).tap();
    await expect.poll(() => messages).toEqual(["삼성전자 종목을 관심 그룹에서 삭제하시겠습니까?"]);
    await expect(card).toBeVisible();
    expect(deletes).toEqual([]);

    page.once("dialog", (dialog) => { messages.push(dialog.message()); void dialog.accept(); });
    await swipeDelete(page).tap();
    await expect(card).toBeHidden();
    expect(messages).toHaveLength(2);
    expect(deletes).toEqual([ITEM_PATH]);
  });
});
