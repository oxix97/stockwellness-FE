import { useState, useMemo } from "react";
import { useNavigate, Navigate } from "react-router";
import { FlaskConical, Sparkles } from "lucide-react";
import { usePortfolio } from "@/hooks/use-portfolio";
import { useAuthStore } from "@/store/auth";
import { Badge, Button, Label, Skeleton, Slider, Switch } from "@/app/components/ui";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip } from "recharts";
import { PageHeader } from "@/app/components/shared";
import {
  buildBacktestWeightsPayload,
  distributeWeightsEqually,
  normalizeRemainingWeights,
} from "@/utils/backtest-display";
import type { BacktestPeriod, BacktestRouteState, BacktestStrategy, BenchmarkCode, RebalancingPeriod } from "@/types/api";

const periods: ReadonlyArray<{ id: BacktestPeriod; label: string }> = [
  { id: "1W", label: "최근 1주" },
  { id: "1M", label: "최근 1개월" },
  { id: "3M", label: "최근 3개월" },
  { id: "6M", label: "최근 6개월" },
  { id: "1Y", label: "최근 1년" },
];

const strategies: ReadonlyArray<{ id: BacktestStrategy; label: string; description: string }> = [
  { id: "DCA", label: "적립식 (DCA)", description: "매달 일정 금액을 추가 투자" },
  { id: "LUMP_SUM", label: "거치식 (Lump Sum)", description: "한 번에 전액 투자" },
];

const benchmarks: ReadonlyArray<{ id: BenchmarkCode; label: string; description: string }> = [
  { id: "KOSPI", label: "KOSPI", description: "국내 대형주 시장" },
  { id: "KOSDAQ", label: "KOSDAQ", description: "국내 성장주 시장" },
  { id: "SP500", label: "S&P500", description: "미국 대표 500개 기업" },
];

const rebalancing: ReadonlyArray<{ id: RebalancingPeriod; label: string }> = [
  { id: "NONE", label: "안 함" },
  { id: "MONTHLY", label: "매월" },
  { id: "QUARTERLY", label: "매 분기" },
  { id: "YEARLY", label: "매년" },
];

const COLORS = ["#8884d8", "#82ca9d", "#ffc658", "#ff8042", "#0088fe", "#00C49F", "#FFBB28", "#FF8042"];
const WEIGHT_SUM_TOLERANCE = 0.000001;

export function BacktestSetup() {
  const navigate = useNavigate();
  const portfolioId = useAuthStore((s) => s.portfolioId);
  const { holdings, isLoading } = usePortfolio();

  // ── 훅은 조건부 return 이전에 모두 선언 ──────────────────
  const [amountInput, setAmountInput] = useState("10000000");
  const [selectedStrategy, setSelectedStrategy] = useState<BacktestStrategy>("LUMP_SUM");
  const [selectedPeriod, setSelectedPeriod] = useState<BacktestPeriod>("1Y");
  const [selectedBenchmark, setSelectedBenchmark] = useState<BenchmarkCode>("KOSPI");
  const [selectedRebalancing, setSelectedRebalancing] = useState<RebalancingPeriod>("NONE");
  const [dividendReinvested, setDividendReinvested] = useState(true);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [excludedSymbols, setExcludedSymbols] = useState<Set<string>>(() => new Set());

  const parsedAmount = Number(amountInput);
  const amountError = amountInput.trim() === "" || !Number.isFinite(parsedAmount) || parsedAmount <= 0
    ? "투자 금액은 1원 이상 입력해주세요."
    : !Number.isInteger(parsedAmount)
      ? "투자 금액은 정수로 입력해주세요."
      : null;

  // 포트폴리오 로드 완료 후 초기 비중 설정
  const portfolioItems = holdings?.items ?? [];
  const initializedWeights = useMemo(() => {
    if (portfolioItems.length === 0) return {};
    return Object.fromEntries(portfolioItems.map((item) => [item.symbol, item.targetWeight ?? 0]));
  }, [portfolioItems]);

  const activeWeights = Object.keys(weights).length > 0 ? weights : initializedWeights;
  const activeItems = portfolioItems.filter((item) => !excludedSymbols.has(item.symbol));
  const zeroWeightItems = activeItems.filter((item) => {
    const value = activeWeights[item.symbol] ?? 0;
    return !Number.isFinite(value) || value <= 0;
  });
  const positiveActiveItems = activeItems.filter((item) => {
    const value = activeWeights[item.symbol] ?? 0;
    return Number.isFinite(value) && value > 0;
  });
  const itemWeights = activeItems.map((item) => activeWeights[item.symbol] ?? 0);
  const rawTotalWeight = itemWeights.reduce((sum, value) => sum + value, 0);
  const isTotalWeightValid =
    Number.isFinite(rawTotalWeight) && Math.abs(rawTotalWeight - 100) <= WEIGHT_SUM_TOLERANCE;
  const hasNonPositiveWeight = zeroWeightItems.length > 0;
  const displayTotalWeight = isTotalWeightValid ? 100 : Number(rawTotalWeight.toFixed(2));
  const isWeightsValid = activeItems.length > 0 && isTotalWeightValid && !hasNonPositiveWeight;
  const canStart = isWeightsValid && amountError === null;

  const weightError =
    portfolioItems.length === 0
      ? "포트폴리오에 종목이 있어야 백테스트를 시작할 수 있습니다."
      : activeItems.length === 0
        ? "시뮬레이션할 종목을 1개 이상 포함해주세요."
        : hasNonPositiveWeight && !isTotalWeightValid
          ? "모든 종목의 비중을 0%보다 크게 설정하고, 비중 합계를 정확히 100%에 맞춰주세요."
          : hasNonPositiveWeight
            ? "모든 종목의 비중은 0%보다 커야 합니다. 0% 종목의 비중을 조정해주세요."
            : !isTotalWeightValid
              ? "비중 합계를 정확히 100%에 맞춰야 백테스트를 시작할 수 있습니다."
              : null;

  const handleWeightChange = (symbol: string, value: number) => {
    const roundedValue = Math.round(value);
    setWeights((prev) => ({ ...(Object.keys(prev).length > 0 ? prev : initializedWeights), [symbol]: roundedValue }));
  };

  const handleEqualDistribute = () => {
    if (activeItems.length === 0) return;
    const distributed = distributeWeightsEqually(activeItems.map((item) => item.symbol));
    setWeights((prev) => ({
      ...(Object.keys(prev).length > 0 ? prev : initializedWeights),
      ...distributed,
    }));
  };

  const handleExcludeZeroWeights = () => {
    if (zeroWeightItems.length === 0 || positiveActiveItems.length === 0) return;
    const nextExcluded = new Set(excludedSymbols);
    for (const item of zeroWeightItems) {
      nextExcluded.add(item.symbol);
    }
    setExcludedSymbols(nextExcluded);

    const normalized = normalizeRemainingWeights(
      positiveActiveItems.map((item) => ({
        symbol: item.symbol,
        weight: activeWeights[item.symbol] ?? 0,
      })),
    );
    setWeights((prev) => ({
      ...(Object.keys(prev).length > 0 ? prev : initializedWeights),
      ...normalized,
    }));
  };

  const handleToggleExclude = (symbol: string) => {
    setExcludedSymbols((prev) => {
      const next = new Set(prev);
      if (next.has(symbol)) {
        next.delete(symbol);
      } else {
        next.add(symbol);
      }
      return next;
    });
  };

  // 차트 데이터 구성
  const chartData = useMemo(() => {
    return activeItems.map((item, idx) => {
      const displayName = item.name || item.symbol;
      return {
        name: displayName,
        value: activeWeights[item.symbol] ?? 0,
        color: COLORS[idx % COLORS.length]
      };
    }).filter(d => d.value > 0);
  }, [activeItems, activeWeights]);

  if (!portfolioId) return <Navigate to="/portfolio" replace />;

  if (isLoading) {
    return (
      <div className="page-shell page-content min-h-screen py-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-40 w-full rounded-3xl" />
        <Skeleton className="h-32 w-full rounded-3xl" />
        <Skeleton className="h-32 w-full rounded-3xl" />
      </div>
    );
  }

  const handleStartBacktest = () => {
    if (!canStart) return;

    const normalizedWeights = buildBacktestWeightsPayload(
      activeItems.map((item) => item.symbol),
      activeWeights,
    );

    const routeState: BacktestRouteState = {
      strategy: selectedStrategy,
      amount: parsedAmount,
      primaryBenchmark: selectedBenchmark,
      period: selectedPeriod,
      rebalancingPeriod: selectedRebalancing,
      dividendReinvested,
      weights: normalizedWeights,
    };

    navigate("/backtest/result", { state: routeState });
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <PageHeader title="포트폴리오 시뮬레이션" description="현재 전략을 과거 데이터에 바로 적용해보는 모바일 웹 설정 화면" showBack />

      <div className="page-shell page-content space-y-6 py-6">
        <section className="rounded-[32px] border border-border bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-primary)_10%,var(--color-card)),var(--color-card))] px-5 py-6 shadow-[0_22px_56px_-42px_rgba(15,23,42,0.38)]">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/8 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            Backtest setup
          </div>
          <div className="mt-4 text-foreground text-[length:var(--mobile-hero-title-size)] font-bold leading-[1.12] tracking-tight min-[421px]:text-[1.875rem]">
            이 전략이 과거에도
            <br />
            통했는지 바로 확인하세요
          </div>
          <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
            투자 전략, 금액, 기간, 리밸런싱 주기를 고르고 지금 포트폴리오를 과거 데이터에 적용해봅니다.
          </p>
        </section>

        <section className="rounded-[32px] border border-border bg-card shadow-[0_18px_42px_-36px_rgba(15,23,42,0.28)]">
          <div className="border-b border-border px-5 py-5">
            <div className="text-foreground mb-4 font-bold text-xl">투자 전략</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {strategies.map((strategy) => (
                <button
                  type="button"
                  key={strategy.id}
                  aria-pressed={selectedStrategy === strategy.id}
                  onClick={() => setSelectedStrategy(strategy.id)}
                  className={`rounded-3xl border-2 p-5 text-left transition-all ${
                    selectedStrategy === strategy.id ? "border-primary bg-primary/5 shadow-md" : "border-border bg-background"
                  }`}
                >
                  <div className={`mb-1 font-bold ${selectedStrategy === strategy.id ? "text-primary" : "text-foreground"}`}>
                    {strategy.label}
                  </div>
                  <div className="text-xs leading-tight text-muted-foreground">{strategy.description}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="border-b border-border px-5 py-5">
            <Label htmlFor="backtest-amount" className="text-foreground mb-4 block font-bold text-xl">
              {selectedStrategy === "DCA" ? "월 투자금액" : "초기 투자금액"}
            </Label>
            <div className="rounded-3xl bg-secondary/50 p-8 text-right">
              <input
                id="backtest-amount"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                aria-invalid={amountError !== null}
                className="w-full bg-transparent text-right text-[length:var(--mobile-number-xl)] font-bold text-foreground outline-none md:text-4xl"
              />
              <div className="mt-2 font-bold text-muted-foreground">원</div>
            </div>
            {amountError && <p className="mt-2 text-sm font-medium text-destructive" role="alert">{amountError}</p>}
          </div>

          <div className="border-b border-border px-5 py-5">
            <div className="text-foreground mb-4 font-bold text-[18px]">시뮬레이션 기간</div>
            <div className="grid grid-cols-2 gap-3">
              {periods.map((period) => (
                <button
                  type="button"
                  key={period.id}
                  aria-pressed={selectedPeriod === period.id}
                  onClick={() => setSelectedPeriod(period.id)}
                  className={`rounded-2xl py-4 text-base font-semibold transition-all ${
                    selectedPeriod === period.id ? "bg-primary text-primary-foreground shadow-lg" : "border border-border bg-background text-foreground"
                  }`}
                >
                  {period.label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-b border-border px-5 py-5">
            <div className="mb-4 text-foreground font-bold text-[18px]">벤치마크</div>
            <div className="grid grid-cols-1 gap-3 min-[421px]:grid-cols-3" role="group" aria-label="벤치마크">
              {benchmarks.map((benchmark) => (
                <button
                  type="button"
                  key={benchmark.id}
                  aria-label={benchmark.label}
                  aria-pressed={selectedBenchmark === benchmark.id}
                  onClick={() => setSelectedBenchmark(benchmark.id)}
                  className={`rounded-2xl border-2 p-4 text-left transition-all ${
                    selectedBenchmark === benchmark.id
                      ? "border-primary bg-primary/5 shadow-md"
                      : "border-border bg-background"
                  }`}
                >
                  <div className={`font-bold ${selectedBenchmark === benchmark.id ? "text-primary" : "text-foreground"}`}>
                    {benchmark.label}
                  </div>
                  <div className="mt-1 text-xs leading-tight text-muted-foreground">{benchmark.description}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="border-b border-border px-5 py-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="text-foreground font-bold text-xl">자산 구성 및 비중</div>
              <span className={`text-sm font-bold tabular-nums ${isWeightsValid ? "text-primary" : "text-destructive"}`}>
                합계 {displayTotalWeight}%
              </span>
            </div>

            <div className="relative mb-8 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={chartData} innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value" animationDuration={500}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} stroke="none" />
                    ))}
                  </Pie>
                  <RechartsTooltip contentStyle={{ borderRadius: "16px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)" }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
                <div className="text-xs font-medium text-muted-foreground">총 비중</div>
                <div className={`text-xl font-bold ${isWeightsValid ? "text-foreground" : "text-destructive"}`}>
                  {displayTotalWeight}%
                </div>
              </div>
            </div>

            {zeroWeightItems.length > 0 && (
              <div
                role="alert"
                className="mb-5 rounded-2xl border border-destructive/40 bg-destructive/5 px-4 py-4 text-left"
              >
                <p className="text-sm font-medium leading-6 text-destructive">
                  비중이 0%인 종목({zeroWeightItems.map((item) => item.name || item.symbol).join(", ")})이 있어
                  시뮬레이션을 시작할 수 없습니다. 비중을 배분하거나 이번 시뮬레이션에서 제외해 주세요.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleEqualDistribute}
                    className="min-h-11 rounded-xl border-border bg-background px-4 font-semibold text-foreground"
                  >
                    균등 배분
                  </Button>
                  {positiveActiveItems.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleExcludeZeroWeights}
                      className="min-h-11 rounded-xl border-border bg-background px-4 font-semibold text-foreground"
                    >
                      0% 종목 제외
                    </Button>
                  )}
                </div>
              </div>
            )}

            {zeroWeightItems.length === 0 && !isTotalWeightValid && activeItems.length > 0 && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-secondary/40 px-4 py-3">
                <span className="text-xs font-medium text-muted-foreground">
                  비중 합계를 100%로 맞춰주세요.
                </span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleEqualDistribute}
                  className="min-h-11 rounded-xl border-border bg-background px-4 font-semibold text-foreground"
                >
                  균등 배분
                </Button>
              </div>
            )}

            {portfolioItems.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">포트폴리오에 종목이 없습니다.</div>
            ) : (
              <div className="space-y-4">
                {portfolioItems.map((item, idx) => {
                  const isExcluded = excludedSymbols.has(item.symbol);
                  const w = activeWeights[item.symbol] ?? 0;
                  const isZero = !isExcluded && w <= 0;
                  const color = COLORS[idx % COLORS.length];
                  const displayName = item.name || item.symbol;
                  const hasName = !!item.name;

                  return (
                    <div
                      key={item.symbol}
                      className={`rounded-2xl border px-4 py-4 transition-colors ${
                        isExcluded
                          ? "border-dashed border-border bg-muted/30 opacity-75"
                          : isZero
                            ? "border-destructive/60 bg-destructive/5"
                            : "border-border bg-background"
                      }`}
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <div className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-foreground">{displayName}</p>
                            {hasName && <p className="text-xs font-medium uppercase text-muted-foreground">{item.symbol}</p>}
                          </div>
                          {isZero && (
                            <Badge variant="outline" className="border-destructive/40 bg-background/80 text-destructive">
                              비중 0% · 조정 필요
                            </Badge>
                          )}
                          {isExcluded && (
                            <Badge variant="outline" className="border-border bg-background/80 text-muted-foreground">
                              시뮬레이션 제외됨
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {isExcluded ? (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => handleToggleExclude(item.symbol)}
                              aria-label={`${displayName} 시뮬레이션에 다시 포함`}
                              className="min-h-11 rounded-xl px-3 text-xs font-semibold"
                            >
                              다시 포함
                            </Button>
                          ) : (
                            <>
                              {activeItems.length >= 2 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  onClick={() => handleToggleExclude(item.symbol)}
                                  aria-label={`${displayName} 시뮬레이션에서 제외`}
                                  className="min-h-11 rounded-xl px-3 text-xs font-semibold text-muted-foreground hover:text-foreground"
                                >
                                  시뮬레이션 제외
                                </Button>
                              )}
                              <span className={`w-12 text-right text-sm font-bold tabular-nums ${w > 0 ? "text-primary" : "text-destructive"}`}>
                                {w}%
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      {!isExcluded && (
                        <Slider
                          thumbAriaLabel={`${displayName} 비중`}
                          aria-label={`${displayName} 비중`}
                          aria-valuetext={`${w}%`}
                          value={[w]}
                          onValueChange={([v]) => handleWeightChange(item.symbol, v)}
                          min={0}
                          max={100}
                          step={1}
                          className="w-full"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-b border-border px-5 py-5 flex items-center justify-between">
            <div className="flex-1 pr-4">
              <Label htmlFor="dividend-reinvest" className="text-foreground font-bold text-[18px] cursor-pointer block">
                배당금 재투자
              </Label>
              <p className="text-xs text-muted-foreground mt-1">배당금을 해당 종목에 즉시 재투자합니다.</p>
            </div>
            <Switch 
              id="dividend-reinvest"
              checked={dividendReinvested} 
              onCheckedChange={setDividendReinvested} 
            />
          </div>

          <div className="px-5 py-5">
            <div className="text-foreground mb-4 font-bold text-[18px]">리밸런싱 주기</div>
            <div className="grid grid-cols-2 gap-3">
              {rebalancing.map((option) => (
                <button
                  type="button"
                  key={option.id}
                  aria-pressed={selectedRebalancing === option.id}
                  onClick={() => setSelectedRebalancing(option.id)}
                  className={`rounded-2xl py-3 font-semibold transition-all ${
                    selectedRebalancing === option.id ? "bg-primary text-primary-foreground" : "border border-border bg-background text-foreground"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className="rounded-[28px] border border-border bg-card px-5 py-5 shadow-[0_18px_42px_-36px_rgba(15,23,42,0.28)]">
          <button
            type="button"
            onClick={handleStartBacktest}
            disabled={!canStart}
            className={`flex w-full items-center justify-center gap-3 rounded-2xl py-4 text-base font-bold transition-transform ${
              canStart ? "bg-primary text-primary-foreground shadow-lg active:scale-[0.98]" : "bg-secondary text-muted-foreground"
            }`}
          >
            <FlaskConical className="h-5 w-5" />
            시뮬레이션 시작하기
          </button>
          {weightError && (
            <p role="alert" className="mt-3 text-center text-xs font-medium text-destructive">
              {weightError}
            </p>
          )}
          <p className="mt-3 text-center text-xs leading-5 text-muted-foreground">
            EOD 종가 기준 참고 결과이며 실제 거래의 수수료·세금과 차이가 날 수 있습니다.
          </p>
        </div>
      </div>

    </div>
  );
}
