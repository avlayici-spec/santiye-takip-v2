import { getCashFlowData } from "@/app/actions/cashflow";
import { getAccounts, getTransactions } from "@/app/actions/kasa";
import { getChecks } from "@/app/actions/supplier";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function FinansPage() {
  const [cashFlowRes, accountsRes, transactionsRes, checksRes] =
    await Promise.all([
      getCashFlowData(12),
      getAccounts(),
      getTransactions({ limit: 100 }),
      getChecks(),
    ]);

  return (
    <ClientPage
      initialData={cashFlowRes.success ? cashFlowRes.data : null}
      initialAccounts={accountsRes.success ? JSON.parse(JSON.stringify(accountsRes.accounts)) : []}
      initialSummary={accountsRes.success ? accountsRes.summary : null}
      initialTransactions={transactionsRes.success ? JSON.parse(JSON.stringify(transactionsRes.transactions)) : []}
      initialChecks={checksRes.success ? JSON.parse(JSON.stringify(checksRes.checks)) : []}
    />
  );
}
