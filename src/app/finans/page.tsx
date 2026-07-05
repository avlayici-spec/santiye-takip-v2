import { getCashFlowData } from "@/app/actions/cashflow";
import { getAccounts, getTransactions } from "@/app/actions/kasa";
import ClientPage from "./ClientPage";

export const dynamic = 'force-dynamic';

export default async function FinansPage() {
  const [cashFlowRes, accountsRes, transactionsRes] = await Promise.all([
    getCashFlowData(12),
    getAccounts(),
    getTransactions({ limit: 100 })
  ]);
  
  return <ClientPage 
    initialData={cashFlowRes.success ? cashFlowRes.data : null}
    initialAccounts={accountsRes.success ? accountsRes.accounts : []}
    initialSummary={accountsRes.success ? accountsRes.summary : null}
    initialTransactions={transactionsRes.success ? transactionsRes.transactions : []}
  />;
}
