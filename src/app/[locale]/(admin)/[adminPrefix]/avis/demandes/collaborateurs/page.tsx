// Demandes d'avis — collaborateurs : interrupteur, liste des invitations, révocation.

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardeRole } from "@/server/auth/garde-page";
import { peutOuvrirLesAvis } from "@/server/auth/habilitations";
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
  const acces = await gardeRole(`/fr/${adminPrefix}/login`, peutOuvrirLesAvis);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  }
  const role = acces.role;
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
