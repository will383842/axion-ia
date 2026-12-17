/**
 * Lot L7 : console « Suivi des gardes » (onglets « En cours » et « À venir »).
 * Administrateurs en lecture ; gestes d'arbitrage réservés au super administrateur (revérifié dans chaque action).
 * Derrière `equipe.garde_demandes` : éteint, la page ne lit RIEN. Server Component, force-dynamic, noindex.
 */
import type { Metadata } from "next";
import Link from "next/link";

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { SuiviGarde, type Onglet } from "@/components/admin/collaborateurs/SuiviGarde";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { estSuperAdmin } from "@/server/auth/habilitations";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { lireSuiviAVenir, lireSuiviEnCours } from "@/server/equipe/demandes/suivi-garde";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Suivi des gardes | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

type Recherche = { onglet?: string; filtre?: string; resultat?: string };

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
    () => "Le suivi des gardes est réservé aux administrateurs.",
  );
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={base} />;

  const ouvert = await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes).catch(() => false);
  if (!ouvert) {
    return (
      <AdminPageShell width="wide">
        <AdminPageHeader
          title="Suivi des gardes"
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
        title="Suivi des gardes"
        description="Les demandes gardées pour les apporteurs : ce qu'il faut appeler, vérifier, et ce qui arrive."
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
        superAdmin={estSuperAdmin(acces.role)}
        resultat={q.resultat === "ok" ? "ok" : q.resultat === "refus" ? "refus" : null}
        enCours={enCours}
        aVenir={aVenir}
        maintenant={maintenant}
      />
    </AdminPageShell>
  );
}
