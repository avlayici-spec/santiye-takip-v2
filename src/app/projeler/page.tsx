import { getProjects } from "@/app/actions/project";
import ClientPage from "./ClientPage";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function ProjelerPage({
  searchParams,
}: {
  searchParams: Promise<{ siteId?: string }> | any;
}) {
  const [projects, sites, m2Prices, resolvedParams] = await Promise.all([
    getProjects(),
    prisma.site.findMany({
      orderBy: { name: "asc" },
    }),
    prisma.estimatedM2Price.findMany(),
    searchParams,
  ]);

  const filterSiteId = resolvedParams?.siteId || null;

  // Serialize to avoid Date object to Client Component error
  const serializedProjects = JSON.parse(JSON.stringify(projects));
  const serializedSites = JSON.parse(JSON.stringify(sites));
  const serializedM2Prices = JSON.parse(JSON.stringify(m2Prices));

  return (
    <ClientPage
      initialProjects={serializedProjects}
      sites={serializedSites}
      filterSiteId={filterSiteId}
      estimatedPrices={serializedM2Prices}
    />
  );
}
