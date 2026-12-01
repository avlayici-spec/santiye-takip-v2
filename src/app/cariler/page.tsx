import { getSuppliers, getChecks } from "@/app/actions/supplier";
import { getProjects } from "@/app/actions/project";
import { getCategories } from "@/app/actions/category";
import prisma from "@/lib/prisma";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function CarilerPage() {
  const [suppliers, checksRes, accounts, sites, projects, categories] =
    await Promise.all([
      getSuppliers(),
      getChecks(),
      prisma.account.findMany({
        where: { isActive: true },
        orderBy: [{ type: "asc" }, { name: "asc" }],
      }),
      prisma.site.findMany({ orderBy: { name: "asc" } }),
      getProjects(),
      getCategories(),
    ]);

  return (
    <ClientPage
      initialSuppliers={JSON.parse(JSON.stringify(suppliers))}
      initialChecks={JSON.parse(JSON.stringify(checksRes.checks || []))}
      accounts={JSON.parse(JSON.stringify(accounts))}
      sites={JSON.parse(JSON.stringify(sites))}
      projects={JSON.parse(JSON.stringify(projects))}
      categories={JSON.parse(JSON.stringify(categories))}
    />
  );
}
