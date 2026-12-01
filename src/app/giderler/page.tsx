import { getExpenses } from "@/app/actions/expense";
import { getProjects } from "@/app/actions/project";
import { getCategories } from "@/app/actions/category";
import { getSupplierOptions } from "@/app/actions/supplier";
import prisma from "@/lib/prisma";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function GiderlerPage() {
  const [saniyeExpenses, projects, categories, sites, accounts, suppliers] =
    await Promise.all([
      getExpenses("SANTIYE"),
      getProjects(),
      getCategories(),
      prisma.site.findMany({ orderBy: { name: "asc" } }),
      prisma.account.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
      getSupplierOptions(),
    ]);

  const serializedExpenses = JSON.parse(JSON.stringify(saniyeExpenses));
  const serializedProjects = JSON.parse(JSON.stringify(projects));
  const serializedCategories = JSON.parse(JSON.stringify(categories));
  const serializedSites = JSON.parse(JSON.stringify(sites));
  const serializedAccounts = JSON.parse(JSON.stringify(accounts));
  const serializedSuppliers = JSON.parse(JSON.stringify(suppliers));

  return (
    <ClientPage
      initialExpenses={serializedExpenses}
      projects={serializedProjects}
      categories={serializedCategories}
      sites={serializedSites}
      accounts={serializedAccounts}
      suppliers={serializedSuppliers}
    />
  );
}
