/**
 * Content Generator — Console « Équipe éditoriale » (PR 17).
 * Marche / arrêt (administrateurs seulement), quotas, articles à relire (éditeurs aussi).
 */

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getRefusAValider } from "@/server/actions/content-gen/refus-reecriture";
import { getPilotageEquipe } from "@/server/actions/content-gen/equipe-editoriale";
import { EquipeEditorialeClient } from "./EquipeEditorialeClient";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
}

export default async function EquipeEditorialePage({ params }: PageProps) {
  const { adminPrefix } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);

  const { role } = session.user as { role?: string };

  let pilotage;
  let refus;
  try {
    pilotage = await getPilotageEquipe();
    refus = await getRefusAValider();
  } catch {
    // Non administrateur (ex. lecteur) : même repli que les autres pages console.
    redirect(`/fr/${adminPrefix}`);
  }

  return (
    <EquipeEditorialeClient
      adminPrefix={adminPrefix}
      peutRegler={role === "super_admin" || role === "admin"}
      etat={pilotage.etat}
      quotas={pilotage.quotas}
      delais={
        pilotage.delaisIndexation && {
          medianeHeures30j: pilotage.delaisIndexation.medianeHeures30j,
          articles: pilotage.delaisIndexation.articles.map((a) => ({
            id: a.id,
            titre: a.titre,
            publieLe: a.publieLe.toISOString(),
            delaiHeures: a.delaiHeures,
          })),
        }
      }
      refus={refus.map((r) => ({ ...r, creeAt: r.creeAt.toISOString() }))}
      aRelire={pilotage.aRelire.map((a) => ({ ...a, creeLe: a.creeLe.toISOString() }))}
    />
  );
}
