// « Mes statistiques » : les chiffres de l'apporteur, en LECTURE SEULE.
//
// `/apporteur/dossier/<id>/<jeton>/stats` : même lien personnel que l'espace. La page ne calcule
// rien elle-même : `lireStatsEspace` assemble des chiffres DÉJÀ cloisonnés (aucun prix client,
// aucune donnée d'un autre apporteur). Aucune mise en regard entre apporteurs, aucune cible chiffrée.
// Composant SERVEUR (aucun JavaScript envoyé au navigateur).
//
//   · interrupteur éteint, lien faux ou révoqué, dossier non signé, mode restreint → 404 neutre ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404 ;
//   · base en panne → `error.tsx` de l'espace, jamais « 0 € » par défaut.

import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { lireStatsEspace } from "@/features/apporteurs-reseau/stats-espace-lecture";
import { periodeDepuis } from "@/features/apporteurs-reseau/stats-espace";

import { Coquille, EcranEtat } from "../Coquille";
import { TEXTES } from "../textes";
import { VueStats } from "../_vues/VueStats";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes statistiques — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function StatsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams: Promise<{ [cle: string]: string | string[] | undefined }>;
}) {
  const { id, jeton } = await params;
  if (!mesCommissionsActive()) notFound();
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) {
    return (
      <Coquille>
        <EcranEtat
          pastilleTexte={TEXTES.exemplePastille}
          titre={TEXTES.exempleTitre}
          ligne={TEXTES.exempleLigne}
        />
      </Coquille>
    );
  }
  const dossier = await lireDossierOuAccueil(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();

  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const periode = periodeDepuis((await searchParams).mois);
  const vue = await lireStatsEspace(dossier.id, new Date(), periode);

  return (
    <VueStats
      dossier={dossier}
      contexte={{ mode: "apporteur", id: dossier.id, jeton, base }}
      vue={vue}
      periode={periode}
    />
  );
}
