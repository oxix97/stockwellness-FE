import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Account } from "@/types/actual";
import { ActualInvestment } from "../../screens/ActualInvestment";
import { AccountSwitcher } from "../AccountSwitcher";

const handlers = { onSelect: vi.fn(), onCreate: vi.fn(), onRename: vi.fn() };
const actual: Account = {
  accountId: 7, accountType: "ACTUAL", name: "연금", brokerLabel: null,
  baseCurrency: "KRW", accountVersion: 0, ledgerVersion: 0,
};

describe("AccountSwitcher", () => {
  it("가상 선택 시 실계정 조회 성공 전에는 미연동으로 단정하지 않는다", () => {
    const props = { ...handlers, accounts: [], selection: { type: "SIMULATION" as const, id: "42" }, hasSimulation: true };
    const { rerender } = render(<AccountSwitcher {...props} accountsLoaded={false} />);
    expect(screen.queryByText(/연동된 실제 계정이 없어/)).not.toBeInTheDocument();
    rerender(<AccountSwitcher {...props} />);
    expect(screen.getByText("현재 선택").nextElementSibling).toHaveTextContent(/^가상 포트폴리오$/);
    expect(screen.getByText(/연동된 실제 계정이 없어/)).toBeInTheDocument();
  });

  it("실제 계정 유무와 선택 상태를 구분한다", () => {
    const props = { ...handlers, hasSimulation: false };
    const { rerender } = render(<AccountSwitcher {...props} accounts={[]} selection={null} />);
    expect(screen.getByText("실제 계정 · 미연동")).toBeInTheDocument();
    rerender(<AccountSwitcher {...props} accounts={[actual]} selection={null} />);
    expect(screen.getByText("계정 선택")).toBeInTheDocument();
    rerender(<AccountSwitcher {...props} accounts={[actual]} selection={{ type: "ACTUAL", id: 7 }} />);
    expect(screen.getByText("실제 계정 · 연금")).toBeInTheDocument();
  });

  it("미연동 CTA는 기존 추가 버튼과 구별되며 클릭한 요소를 전달한다", () => {
    const create = vi.fn();
    render(<>
      <AccountSwitcher {...handlers} accounts={[]} selection={null} hasSimulation />
      <ActualInvestment onCreateAccount={create} />
    </>);
    expect(screen.getAllByRole("button", { name: "실제 계정 추가" })).toHaveLength(1);
    const first = screen.getByRole("button", { name: "첫 실제 계정 만들기" });
    fireEvent.click(first);
    expect(create).toHaveBeenCalledWith(first);
  });
});
