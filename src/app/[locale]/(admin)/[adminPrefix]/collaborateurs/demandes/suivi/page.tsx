/**
 * Console « Suivi des offres de priorité » (onglets « En cours » et « À venir »).
 * Administrateurs en lecture ; le seul geste est « Nous l'avons appelé ».
 * Derrière `equipe.garde_demandes` : éteint, la page ne lit RIEN. Server Component, force-dynamic, noindex.
 */
import type { Metadata } from "next";
import Link from "next/link";

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { SuiviGarde, type Onglet } from "@/components/admin/collaborateurs/SuiviGarde";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { lireSuiviAVenir, lireSuiviEnCours } from "@/server/equipe/demandes/suivi-garde";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Suivi des offres | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

type Recherche = { onglet?: string; filtre?: string };

export default async function SuiviGardesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
  searchParams?: Promise<Recherche>;
}) {
  const { locale, adminPrefix } = await params;
  const q = (await searchParams) ?? {};
  const base = `/${locale}/${adminPrefix}`;
  const retour = `${base}/collaborateurs/demandes/suivi`;
  const acces = await gardeLectureEchanges(
    `${base}/login`,
    () => "Le suivi des offres est réservé aux administrateurs.",
  );
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={base} />;

  const ouvert = await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes).catch(() => false);
  if (!ouvert) {
    return (
      <AdminPageShell width="wide">
        <AdminPageHeader
          title="Suivi des offres de priorité"
          description="Cette partie n'est pas encore ouverte."
        />
        <p>
          <Link className="underline" href={`${base}/collaborateurs/demandes`}>
            ← Retour aux demandes reçues
          </Link>
        </p>
      </AdminPageShell>
    );
  }

  const onglet: Onglet = q.onglet === "a-venir" ? "a-venir" : "en-cours";
  const maintenant = new Date();
  // Une lecture principale PAR ONGLET : on ne lit que l'onglet affiché.
  const enCours =
    onglet === "en-cours" ? await lireSuiviEnCours(maintenant).catch(() => null) : null;
  const aVenir = onglet === "a-venir" ? await lireSuiviAVenir(maintenant).catch(() => null) : null;

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Suivi des offres de priorité"
        description="Les offres de priorité faites aux apporteurs, celles que la Société a prises en charge, et ce qui arrive."
      />
      <p className="mb-4">
        <Link className="underline" href={`${base}/collaborateurs/demandes`}>
          ← Retour aux demandes reçues
        </Link>
      </p>
      <SuiviGarde
        onglet={onglet}
        filtre={q.filtre ?? null}
        base={base}
        retour={retour}
        enCours={enCours}
        aVenir={aVenir}
        maintenant={maintenant}
      />
    </AdminPageShell>
  );
}
