// Admin — la trame imprimable de l'échange avec un candidat apporteur.
//
// 🔒 Interne. Page admin, jamais un fichier de `public/` : sans session
// autorisée, redirection vers la connexion ; avec une session sans le droit de
// voir les appels, 404. `noindex`, absente du sitemap.
//
// Le segment statique `trame-apporteur` passe avant `imprimes/[id]`.
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { BoutonImprimer } from "@/features/admin-imprimes/BoutonImprimer";
import {
  prenomPourLaTrame,
  TrameEchangeApporteur,
} from "@/features/admin-imprimes/TrameEchangeApporteur";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { peutVoirLesAppels } from "@/features/admin-calendly/acces";
import { peutOuvrirRubriqueApporteurs } from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Trame d'échange apporteur · Axion-IA",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
  searchParams: Promise<{ prenom?: string | string[] }>;
}

export default async function TrameApporteurPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);
  const role = session.user.role;
  if (!peutVoirLesAppels(role) || !peutOuvrirRubriqueApporteurs(role)) notFound();

  const sp = await searchParams;
  const brut = Array.isArray(sp.prenom) ? sp.prenom[0] : sp.prenom;

  const trame = (
    <TrameEchangeApporteur prenom={prenomPourLaTrame(brut)} barre={<BoutonImprimer />} />
  );
  if (!consoleDessinActif()) return trame;
  // Nouveau dessin : la trame et son impression ne changent pas. La peau de la console a une
  // classe `.carte` elle aussi : on retire son ombre et son espacement de titre ici.
  return (
    <>
      <style>
        {
          ".console-dessin .trame-apporteur .carte{box-shadow:none}.console-dessin .trame-apporteur h2{letter-spacing:normal}"
        }
      </style>
      {trame}
    </>
  );
}
