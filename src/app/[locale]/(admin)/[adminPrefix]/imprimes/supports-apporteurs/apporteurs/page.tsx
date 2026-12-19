// Admin — Imprimés > Supports des apporteurs > « Chez les apporteurs » (vue B, lecture seule).
//
// 🔒 Interne. Mêmes gardes que la route `kit-apercu` : chemin de la console (`refuserSiHorsConsole`),
// session, rôle `peutVoirEspaceApporteur` ; sans session, connexion ; rôle refusé, 404. `noindex`.
// Aucune image, aucun rendu de support, aucune génération. Le nom complet exige `peutOuvrirDossierApporteur` : avec les rôles actuels
// (super_admin, admin) `voitPii` vaut toujours vrai, le masquage protège si les droits changent.
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { ChezLesApporteurs } from "@/features/admin-imprimes/ChezLesApporteurs";
import { lireChezLesApporteurs, pageDemandee } from "@/features/admin-imprimes/chez-les-apporteurs";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";
import { peutOuvrirDossierApporteur, peutVoirEspaceApporteur } from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Chez les apporteurs · Imprimés · Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
};

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}

export default async function ChezLesApporteursPage({ params, searchParams }: PageProps) {
  if (await refuserSiHorsConsole(params)) notFound();
  const { adminPrefix } = await params;
  const session = (await auth()) as { user?: { id?: string; role?: string | null } | null } | null;
  if (!session?.user?.id) redirect(`/fr/${adminPrefix}/login`);
  const role = session.user.role ?? "";
  if (!peutVoirEspaceApporteur(role)) notFound();

  const sp = await searchParams;
  const lecture = await lireChezLesApporteurs(pageDemandee(sp.page));
  return (
    <ChezLesApporteurs
      lecture={lecture}
      voitPii={peutOuvrirDossierApporteur(role)}
      adminPrefix={adminPrefix}
    />
  );
}
