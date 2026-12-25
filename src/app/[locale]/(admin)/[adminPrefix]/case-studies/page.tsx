// Listing cas concrets admin (M9 Tier 2 section 5).

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { listCaseStudiesAction } from "@/features/admin-case-studies/actions";
import { CaseStudiesV2 } from "./_v2/CaseStudiesV2";
import { PanneauOuverture } from "./_v2/PanneauOuverture";
import { lireEtatOuverture } from "./_v2/etat-ouverture";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function CaseStudiesListPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const sp = await searchParams;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);

  const result = await listCaseStudiesAction({
    status: sp.status as never,
    sector: sp.sector,
    search: sp.search,
    page: sp.page ? parseInt(sp.page, 10) : 1,
  });

  const ouverture = await lireEtatOuverture();
  const role = (session.user as { role?: string }).role;

  return (
    <CaseStudiesV2
      panneau={
        <PanneauOuverture
          etat={ouverture}
          peutModifier={role === "super_admin" || role === "admin"}
        />
      }
      adminPrefix={adminPrefix}
      searchParams={sp}
      items={result.items}
      total={result.total}
      page={result.page}
      totalPages={result.totalPages}
    />
  );
}
