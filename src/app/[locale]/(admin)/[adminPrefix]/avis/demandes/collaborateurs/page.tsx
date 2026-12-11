// Demandes d'avis — collaborateurs : interrupteur, liste des invitations, révocation.

import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { lireReglageDemandes } from "@/server/reviews/demandes-reglages";
import { listerInvitations } from "@/server/reviews/invitations-liste";
import { EcranDemandes } from "../_composants/EcranDemandes";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function Page({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const sp = await searchParams;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);
  const role = (session.user as { role?: string }).role;
  if (role !== "super_admin" && role !== "admin" && role !== "editor") notFound();
  const erreur = Array.isArray(sp["erreur"]) ? sp["erreur"][0] : sp["erreur"];

  const [reglage, lignes] = await Promise.all([
    lireReglageDemandes("collaborateurs"),
    listerInvitations("collaborateurs"),
  ]);
  return (
    <EcranDemandes
      public="collaborateurs"
      adminPrefix={adminPrefix}
      role={role ?? ""}
      reglage={reglage}
      lignes={lignes}
      peutModifier={role === "super_admin"}
      {...(erreur ? { erreur } : {})}
    />
  );
}
