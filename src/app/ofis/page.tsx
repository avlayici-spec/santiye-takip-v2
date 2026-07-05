import { getStaff } from "@/app/actions/staff";
import { getExpenses } from "@/app/actions/expense";
import { getCategories } from "@/app/actions/category";
import prisma from "@/lib/prisma";
import ClientPage from "./ClientPage";

export const dynamic = 'force-dynamic';

export default async function OfisPage() {
  const [personnel, expenses, categories, accounts] = await Promise.all([
    getStaff(),
    getExpenses(),
    getCategories(),
    prisma.account.findMany({ orderBy: { name: "asc" } })
  ]);
  
  const officeExpenses = expenses.filter((e: any) => e.expenseType === "OFIS");

  // Serialize to avoid Next.js date serialization errors
  const serializedPersonnel = JSON.parse(JSON.stringify(personnel));
  const serializedOfficeExpenses = JSON.parse(JSON.stringify(officeExpenses));
  const serializedCategories = JSON.parse(JSON.stringify(categories));
  const serializedAccounts = JSON.parse(JSON.stringify(accounts));

  return <ClientPage 
    initialPersonnel={serializedPersonnel} 
    initialOfficeExpenses={serializedOfficeExpenses}
    categories={serializedCategories}
    accounts={serializedAccounts}
  />;
}
