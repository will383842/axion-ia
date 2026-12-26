// « Voir son espace » → « VOIR EN TANT QUE » (demande de Will, 2026-12-11).
//
// `/fr/<adminPrefix>/apporteurs/<id>/espace[/<onglet>]` : l'URL d'entrée du bouton est gardée.
// Elle n'affiche plus une copie « lecture seule » de l'espace : elle ouvre une SESSION D'EMPRUNT
// (30 min, liée au compte admin et à cet apporteur) qui mène aux VRAIS écrans, aux vraies routes
// et aux liens actifs, à l'adresse `/apporteur/dossier/<id>/voir-en-tant-que[/…]`.
//
//   1. session + rôle : administrateurs seulement (`super_admin`, `admin`), AVANT toute lecture ;
//   2. onglet connu, sinon 404 ; id UUID et apporteur existant, sinon 404 ;
//   3. un bouton « Ouvrir son espace » (Server Action : un cookie ne se pose pas depuis une page)
//      qui pose la session, inscrit l'ouverture au journal d'audit et mène à l'espace.
//
// Aucun jeton personnel n'est fabriqué, lu, révélé ni invalidé ; aucun e-mail ne part.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AdminButton } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { sousCheminEspace } from "@/components/admin/apporteurs/espace/onglets-console";
import {
  MOTIF_REFUS_EMPRUNT,
  TEXTES_OUVERTURE,
} from "@/components/admin/apporteurs/espace/textes-console";
import { estDossierEssaiPoseParLEquipe } from "@/features/apporteurs-reseau/dossier-essai";
import { ouvrirEmpruntAction } from "@/features/apporteurs-reseau/emprunt/commandes";
import { peutEmprunterEspace } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";
import { peutVoirLesEchanges } from "@/features/dossier-client/roles-echanges";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Voir l'espace de l'apporteur — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PageProps {
  params: Promise<{
    locale?: string;
    adminPrefix: string;
    id: string;
    onglet?: string[] | undefined;
  }>;
}

export default async function VoirEspaceApporteurPage({ params }: PageProps) {
  const { adminPrefix, id, onglet: segments } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  // Rien n'est lu avant ce contrôle : « voir en tant que » est réservé aux administrateurs. L'espace
  // ouvert montre les échanges de l'apporteur (demandes reçues, clients) : la liste A2 du dossier
  // client (`peutVoirLesEchanges`) s'applique aussi — même liste aujourd'hui, et si l'une se resserre,
  // l'emprunt se ferme avec elle.
  if (!peutEmprunterEspace(acces.role) || !peutVoirLesEchanges(acces.role)) {
    return <AccesRefuse motif={MOTIF_REFUS_EMPRUNT} retourHref={`/fr/${adminPrefix}`} />;
  }
  const sousChemin = sousCheminEspace(segments);
  if (sousChemin === null) notFound();
  if (!UUID.test(id)) notFound();

  const a = await prisma.apporteurReseau.findUnique({
    where: { id: id.toLowerCase() },
    select: { id: true, prenom: true, nom: true, siren: true, noteInterne: true },
  });
  if (!a) notFound();

  const prenom = decryptPii(a.prenom) ?? "";
  const nom = decryptPii(a.nom) ?? "";
  const nomComplet = `${prenom} ${nom}`.trim() || "cet apporteur";
  // Mêmes critères que l'emprunt lui-même (`identiteEmprunt`) : ceux posés par l'équipe seulement.
  const essai = estDossierEssaiPoseParLEquipe({ siren: a.siren, noteInterne: a.noteInterne });
  const ficheHref = `/fr/${adminPrefix}/apporteurs/${a.id}`;

  return (
    <div className="mx-auto w-full max-w-[880px] px-[var(--space-admin-6)] py-[var(--space-admin-6)]">
      <div className="bg-mocha text-mocha-fg border-terracotta rounded-lg border-l-[6px] p-5">
        <h1 className="text-[22px] font-bold">{TEXTES_OUVERTURE.titre(nomComplet)}</h1>
        <p className="text-mocha-fg-muted mt-2 text-[16px]">
          {essai ? TEXTES_OUVERTURE.essai : TEXTES_OUVERTURE.reel}
        </p>
        <p className="text-mocha-fg-muted mt-2 text-[15px]">{TEXTES_OUVERTURE.duree}</p>
        <form action={ouvrirEmpruntAction} className="mt-4 flex flex-wrap items-center gap-3">
          <input type="hidden" name="apporteurId" value={a.id} />
          <input type="hidden" name="sousChemin" value={sousChemin} />
          <button
            type="submit"
            className="bg-terracotta border-terracotta min-h-[44px] rounded-lg border px-5 py-2.5 text-[16px] font-semibold"
          >
            {TEXTES_OUVERTURE.ouvrir}
          </button>
          <AdminButton variant="secondary" href={ficheHref}>
            {TEXTES_OUVERTURE.retour}
          </AdminButton>
        </form>
      </div>
    </div>
  );
}
