import { screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, it, expect, vi } from "vitest";
import { renderWithQuery } from "@/test/test-utils";
import { NewListingsSection } from "../NewListingsSection";

vi.mock("@/hooks/use-stock", () => ({
  useStock: () => ({
    newListings: {
      data: [
        {
          ticker: "456789",
          name: "그린에너지",
          marketType: "KOSDAQ",
          sectorName: "친환경",
          status: "HOT",
        },
        { ticker: "0191M0", name: "채권 ETF", marketType: "KOSPI", sectorName: "0000" },
      ],
      isLoading: false,
    },
  }),
}));

describe("NewListingsSection", () => {
  it("신규 상장 카드는 초록 계열 surface와 배지를 사용한다", () => {
    renderWithQuery(
      <MemoryRouter>
        <NewListingsSection />
      </MemoryRouter>
    );

    expect(screen.getByText("그린에너지")).toBeInTheDocument();
    expect(screen.getAllByText("NEW")).toHaveLength(2);
    expect(screen.getByText("친환경")).toBeInTheDocument();
    expect(screen.getByText("미분류")).toBeInTheDocument();
    expect(screen.queryByText("0000")).not.toBeInTheDocument();
    expect(screen.getByText("🔥 HOT")).toBeInTheDocument();
    expect(screen.getByText("KOSDAQ")).toBeInTheDocument();
    expect(screen.getByText("그린에너지").closest("button")).toHaveClass("border-emerald-100/80");
  });
});
