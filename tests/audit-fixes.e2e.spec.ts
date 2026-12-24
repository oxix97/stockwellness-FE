import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures/mock-only-test";

const stock = { ticker: "0191M0", name: "TIGER 미국나스닥100 장기채권 ETF", marketType: "KOSPI", sectorName: "0000", status: "ACTIVE" };
const prices = Array.from({ length: 60 }, (_, i) => {
  const close = 100_800 + Math.round(875 * i / 59);
  return {
    date: new Date(Date.UTC(2026, 9, 14 + i)).toISOString().slice(0, 10),
    open: close, high: close, low: close, close, adjClose: close,
    volume: i === 43 ? 5_000 : i % 5 === 0 ? 1 : 0,
  };
});
const tickers = ["035420", "0191M0", "NVDA", "AAPL"];
const matrix = Object.fromEntries(tickers.map((ticker) => [
  ticker, Object.fromEntries(tickers.map((other) => [other, ticker === other ? 1 : 0.2])),
]));
// #189: 0191M0(신규 상장 ETF)과의 3쌍은 양방향 null, 나머지는 0·음수·양수 실제 값
const nullPairs: Record<string, Record<string, number | null>> = {
  "035420": { NVDA: 0, AAPL: -0.45 },
  NVDA: { "035420": 0, AAPL: 0.2 },
  AAPL: { "035420": -0.45, NVDA: 0.2 },
  "0191M0": {},
};
const nullMatrix = Object.fromEntries(tickers.map((ticker) => [
  ticker, Object.fromEntries(tickers.map((other) => [
    other,
    ticker === other ? 1 : ticker === "0191M0" || other === "0191M0" ? null : nullPairs[ticker][other],
  ])),
]));
const joinedDate = "2026-03-17T03:29:34.906493";
const responses: Record<string, unknown> = {
  "/members/me": { memberId: 9001, nickname: "합성 사용자", createdAt: joinedDate },
  "/investment-accounts": [],
  "/portfolios/1": { id: 1, name: "합성 포트폴리오", items: [] },
  "/portfolios/1/analysis/summary": {
    valuation: { valuationStatus: "COMPLETE", currentTotalValue: 100_800, totalReturnRate: 0, mdd: null, sharpeRatio: null },
    diversification: {
      assetRatios: [{ name: "STOCK", value: 100 }],
      sectorRatios: [{ name: "0000", value: 55 }, { name: "전기·전자", value: 45 }],
    },
    rebalancing: { totalValue: 100_800, items: [] },
  },
  "/portfolios/1/health": { overallScore: 80, categories: {}, nextSteps: [], mdd: -0.15, sharpeRatio: 1.2 },
  "/portfolios/1/advice/latest": { action: "유지", content: "모의 조언", createdAt: "2026-12-16T03:59:07.011180388" },
  "/portfolios/1/analysis/performance/inception/chart": {
    portfolioInceptionDate: "2026-04-20", daysElapsed: 240, dailyResults: [], comparisons: [],
  },
  "/portfolios/1/analysis/correlation": matrix,
  "/watchlist/groups": [{ id: 1, name: "관심 1", itemCount: 1 }],
  "/watchlist/groups/1/items": {
    groupName: "관심 1",
    items: [{ ...stock, currentPrice: 101_675, fluctuationRate: 1.5, rsi: null, rsiStatus: "데이터 없음", note: "", aiInsight: "" }],
  },
  "/stocks/0191M0": stock,
  "/stocks/0191M0/prices/history": {
    prices, ticker: stock.ticker, stockName: stock.name, currency: "KRW", benchmarkName: "KOSPI",
    benchmarks: prices.slice(0, 59).map(({ date }, i) => ({ date, returnRate: -24.62 * i / 58 })),
  },
  "/stocks/0191M0/returns": { stockReturnRate: 0.87, benchmarkReturnRate: -24.62 },
  "/stocks/popular-search": [],
  "/stocks/search/history": [],
  "/stocks/search": {
    content: [stock, { ...stock, ticker: "005930", name: "삼성전자", status: "HALTED", sectorName: "전기·전자" }],
    number: 0, hasNext: false,
  },
  "/stocks/new-listings": [stock],
  "/market-weather/latest": { baseDate: "2026-12-15", marketType: "KOSPI", weatherScore: 48, weatherState: "CLOUDY", topSectors: [], bottomSectors: [] },
  "/market/indexes": { indexes: [] },
  "/sectors/ranking/fluctuation": [{ sectorCode: "0000", sectorName: "0000", fluctuationRate: 1.2, isOverheated: false }],
  "/sectors/0000/detail": {
    sectorCode: "0000", sectorName: "0000", baseDate: "2026-12-15",
    currentPrice: 100, fluctuationRate: 1.2, isOverheated: false,
    diagnosisMessage: "합성 섹터 상세", leadingStocks: [],
  },
  "/sectors/ranking/supply": [],
  "/stocks/ranking/supply": {
    effectiveDate: "2026-12-15",
    requestedDate: "2026-12-15",
    institutionItems: [
      {
        ticker: "005930",
        stockName: "삼성전자",
        sectorName: "전기·전자",
        currentPrice: 71000,
        fluctuationRate: 1.43,
        netBuyingQuantity: 156870,
        netBuyingAmount: 156870000000,
        transactionAmount: 1200000000000,
      },
    ],
    foreignItems: [
      {
        ticker: "000660",
        stockName: "SK하이닉스",
        sectorName: "전기·전자",
        currentPrice: 202000,
        fluctuationRate: -0.98,
        netBuyingQuantity: -59400,
        netBuyingAmount: -59400000000,
        transactionAmount: 800000000000,
      },
    ],
  },
};

async function mockAudit(page: Page) {
  await page.addInitScript((date) => {
    const state = {
      memberId: 9001, email: "mock@example.test", nickname: "합성 사용자", portfolioId: "1",
      accessToken: "synthetic-token", refreshToken: "synthetic-refresh", joinedDate: date, sessionEpoch: 1,
    };
    localStorage.setItem("auth-storage", JSON.stringify({ state, version: 0 }));
    localStorage.setItem("accessToken", state.accessToken);
    localStorage.setItem("refreshToken", state.refreshToken);
    localStorage.setItem("investment-selection-storage", JSON.stringify({
      state: { byMember: { "9001": { type: "SIMULATION", id: "1" } } }, version: 0,
    }));
  }, joinedDate);
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname.slice("/api/v1".length);
    // 미등록 API와 쓰기 요청은 mock-only-test의 차단기로 넘긴다.
    if (route.request().method() !== "GET" || !(path in responses)) return route.fallback();
    return route.fulfill({ json: { success: true, data: responses[path] } });
  });
}

for (const [width, height, colorScheme] of [
  [360, 800, "dark"], [390, 844, "dark"], [390, 844, "light"], [1280, 800, "light"],
] as const) {
  test.describe(`#182/#183 ${width}×${height} ${colorScheme}`, () => {
    test.use({ viewport: { width, height }, colorScheme, serviceWorkers: "block", timezoneId: "America/Los_Angeles" });
    test.beforeEach(async ({ page }) => { await mockAudit(page); });

    test("관심 종목: 조회 시각과 RSI 누락, 카드와 버튼 너비", async ({ page }) => {
      await page.goto("/watchlist");
      const banner = page.getByText(/종가\(EOD\) 기준 · 조회 시각/);
      const badge = page.getByText("탭해 확장");
      const card = page.getByRole("button", { name: /탭해 확장/ });
      await expect(card).toContainText("RSI 없음");
      await expect(card).not.toContainText("중립");
      await expect(banner).toBeVisible();
      expect(await page.locator("main").first().evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      for (const target of [banner, card]) {
        const rect = await target.boundingBox();
        expect(rect).not.toBeNull();
        expect(rect!.x + rect!.width).toBeLessThanOrEqual(width - 12);
      }
      expect(await badge.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe("nowrap");
    });

    test("0191M0: 60개 가격, 종가선과 벤치마크 끝점, 13개 양수 거래량", async ({ page }) => {
      await page.goto("/stock/0191M0");
      await expect(page.getByText("0191M0 · 미분류")).toBeVisible();
      const chart = page.getByRole("group", { name: "가격 차트" });
      const bodies = chart.locator(".recharts-bar-rectangle path");
      await expect(bodies).toHaveCount(60);
      expect(await bodies.evaluateAll((nodes) => nodes.every((node) => node.getBoundingClientRect().height >= 2))).toBe(true);
      for (const series of [".stock-close", ".stock-benchmark"]) {
        const path = chart.locator(`${series} .recharts-line-curve`);
        await expect(path).toBeVisible();
        const plot = await chart.boundingBox();
        if (series === ".stock-benchmark") {
          expect(await path.getAttribute("stroke-dasharray")).toMatch(/^4[ ,]+4$/);
        }
        expect((await path.boundingBox())!.width).toBeGreaterThan(plot!.width * 0.9);
      }
      const volume = page.getByRole("group", { name: "거래량 차트" }).locator(".recharts-bar-rectangle path");
      await expect(volume).toHaveCount(13);
      expect(await volume.evaluateAll((nodes) => nodes.every((node) => node.getBoundingClientRect().height >= 1.99))).toBe(true);
      const label = await page.getByText("거래량", { exact: true }).boundingBox();
      const rsi = await page.getByText("이 주식의 체력은?", { exact: true }).boundingBox();
      expect(rsi!.y - label!.y - label!.height).toBeLessThan(48);
    });

    test("가상 계정 안내, 미산출 지표, 시작일과 회전 헤더 경계", async ({ page }) => {
      await page.goto("/portfolio");
      await expect(page.getByText(/연동된 실제 계정이 없어/)).toBeVisible();
      await expect(page.getByText("가상 포트폴리오 · 가상 포트폴리오")).toHaveCount(0);
      await expect(page.getByText(/시작일: 2026\.04\.20/)).toBeVisible();
      for (const metric of ["MDD", "Sharpe"]) {
        await expect(page.getByRole("group", { name: `${metric} 미산출` })).toContainText("—");
      }
      await page.getByRole("button", { name: /분산도 분석/ }).click();
      const legend = page.getByRole("dialog");
      await expect(legend.getByText("STOCK", { exact: true })).toBeVisible();
      await expect(legend.getByText("미분류", { exact: true })).toBeVisible();
      await expect(legend.getByText("전기·전자", { exact: true })).toBeVisible();
      const slices = legend.locator(".recharts-pie-sector path");
      await expect(slices).toHaveCount(3);
      expect(await slices.evaluateAll((nodes) => nodes.every((node) => {
        const { width, height } = node.getBoundingClientRect();
        return width > 10 && height > 10;
      }))).toBe(true);
      await page.keyboard.press("Escape");
      await expect(legend).toHaveCount(0);
      await page.getByRole("button", { name: /상관관계/ }).click();
      const scroller = page.getByRole("dialog").locator(".overflow-x-auto");
      const headers = scroller.locator(".origin-bottom-left");
      await expect(headers).toHaveCount(tickers.length);
      await expect.poll(() => headers.evaluateAll((nodes) => nodes.every((node) => {
        const area = node.closest(".overflow-x-auto")!.getBoundingClientRect();
        const rect = node.getBoundingClientRect();
        return rect.top >= area.top && rect.right <= area.right;
      }))).toBe(true);
    });

    test("#189 상관관계 계산 불가 셀·안내·범례가 잘리지 않는다", async ({ page }) => {
      await page.route("**/api/v1/portfolios/1/analysis/correlation", (route) =>
        route.fulfill({ json: { success: true, data: nullMatrix } }));
      await page.goto("/portfolio");
      await page.getByRole("button", { name: /상관관계/ }).click();
      const dialog = page.getByRole("dialog");
      const scroller = dialog.locator(".overflow-x-auto");
      const missing = dialog.getByRole("img", { name: /상관계수 계산 불가/ });
      await expect(missing).toHaveCount(6);
      for (const cell of await missing.all()) await expect(cell).toHaveText("—");
      expect(await missing.evaluateAll((nodes) =>
        nodes.every((n) => n.scrollWidth <= n.clientWidth && n.scrollHeight <= n.clientHeight))).toBe(true);
      await expect.poll(async () => {
        const area = await scroller.evaluate((el) => el.getBoundingClientRect().toJSON());
        return missing.evaluateAll((nodes, a) => nodes.every((node) => {
          const rect = node.getBoundingClientRect();
          return rect.left >= a.left && rect.right <= a.right && rect.top >= a.top && rect.bottom <= a.bottom;
        }), area);
      }).toBe(true);

      const notice = dialog.getByText("3개 종목쌍은 공통 거래일 데이터가 부족해 계산할 수 없습니다(—).");
      const legend = dialog.getByText("— 계산 불가 (데이터 부족)");
      for (const target of [notice, legend]) {
        await expect(target).toBeVisible();
        // 데스크탑 right drawer는 슬라이드 인 애니메이션이 끝난 뒤의 위치로 판정한다.
        await expect.poll(async () => {
          const rect = await target.boundingBox();
          return rect !== null && rect.x >= 0 && rect.x + rect.width <= width - 12;
        }).toBe(true);
      }
      await expect(dialog.getByText("종가(EOD) 일간 수익률 기준")).toBeVisible();

      // 0과 음수는 계산 불가와 다른 값으로 남아 있어야 한다.
      await expect(dialog.getByRole("img", { name: "035420 · NVDA 상관계수 0.00" })).toBeVisible();
      await expect(dialog.getByRole("img", { name: "035420 · AAPL 상관계수 -0.45" })).toBeVisible();
      await dialog.screenshot({ path: test.info().outputPath("correlation-null.png") });
    });

    test("홈·검색의 업종과 정지 상태, 가입일, AI 조언 시각", async ({ page }) => {
      await page.goto("/");
      const newListings = page.locator("section").filter({
        has: page.getByRole("heading", { name: "신규 상장", exact: true }),
      });
      const listing = newListings.getByRole("button", { name: /TIGER/ });
      await expect(listing.getByText("미분류", { exact: true })).toBeVisible();
      await expect(page.getByText("0000", { exact: true })).toHaveCount(0);
      await expect(page.locator("ins.adsbygoogle")).toHaveCount(0);
      const sectorSection = page.locator("section").filter({
        has: page.getByRole("heading", { name: "오늘의 주목 섹터", exact: true }),
      });
      const supplySection = page.locator("section").filter({
        has: page.getByRole("heading", { name: /기관·외국인 순매수금액 상위/ }),
      });
      const sectorBox = await sectorSection.boundingBox();
      const supplyBox = await supplySection.boundingBox();
      expect(sectorBox).not.toBeNull();
      expect(supplyBox).not.toBeNull();
      expect(supplyBox!.y - (sectorBox!.y + sectorBox!.height)).toBeLessThanOrEqual(40);
      await page.goto("/search?q=삼성전자");
      await expect(page.getByText("전기·전자", { exact: true })).toBeVisible();
      await expect(page.getByText("거래정지", { exact: true })).toBeVisible();
      await expect(page.getByText("미분류", { exact: true })).toBeVisible();
      await expect(page.getByText(/^(watchable|0000)$/)).toHaveCount(0);
      await page.goto("/more");
      await expect(page.getByText("2026.03.17")).toBeVisible();
      await page.goto("/portfolio");
      await page.getByRole("button", { name: /AI 진단/ }).click();
      await expect(page.getByText("업데이트: 2026.12.16 12:59")).toBeVisible();
    });
  });
}
