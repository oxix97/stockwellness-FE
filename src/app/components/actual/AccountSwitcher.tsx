import type { Account } from "@/types/actual";
import type { InvestmentSelection } from "@/store/investment-selection";
import { Button } from "@/app/components/ui/button";

interface Props {
  accounts: Account[];
  accountsLoaded?: boolean;
  selection: InvestmentSelection | null;
  onSelect: (selection: InvestmentSelection) => void;
  onCreate: (trigger: HTMLButtonElement) => void;
  onRename: (account: Account, trigger: HTMLButtonElement) => void;
  onCreateSimulation?: () => void;
  hasSimulation: boolean;
}

export function AccountSwitcher({
  accounts, accountsLoaded = true, selection, onSelect, onCreate, onRename, onCreateSimulation, hasSimulation,
}: Props) {
  const empty = accountsLoaded && accounts.length === 0;
  const selected = selection?.type === "ACTUAL"
    ? accounts.find((account) => account.accountId === selection.id)
    : undefined;
  let label = empty ? "실제 계정 · 미연동" : "계정 선택";
  if (selection?.type === "SIMULATION") label = "가상 포트폴리오";
  if (selected) label = `실제 계정 · ${selected.name}`;
  return <section aria-label="계정 선택" className="page-shell page-content pt-4">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4">
      <div>
        <p className="text-xs text-muted-foreground">현재 선택</p>
        <p className="font-semibold">{label}</p>
        {empty && selection?.type === "SIMULATION" && (
          <p className="mt-1 text-sm text-muted-foreground">
            연동된 실제 계정이 없어 가상 포트폴리오를 표시하고 있습니다.
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {accounts.map((account) => <Button className="min-h-11" key={account.accountId} size="sm" variant={selection?.type === "ACTUAL" && selection.id === account.accountId ? "default" : "outline"} onClick={() => onSelect({ type: "ACTUAL", id: account.accountId })}>{account.name}</Button>)}
        {selected && <Button className="min-h-11" size="sm" variant="ghost" onClick={(event) => onRename(selected, event.currentTarget)}>이름 변경</Button>}
        <Button className="min-h-11" size="sm" variant="outline" onClick={(event) => onCreate(event.currentTarget)}>실제 계정 추가</Button>
        {hasSimulation && <Button className="min-h-11" size="sm" variant={selection?.type === "SIMULATION" ? "default" : "outline"} onClick={() => onSelect({ type: "SIMULATION", id: "legacy" })}>가상 포트폴리오</Button>}
        {!hasSimulation && onCreateSimulation && <Button className="min-h-11" size="sm" onClick={onCreateSimulation}>가상 포트폴리오 만들기</Button>}
      </div>
    </div>
  </section>;
}
