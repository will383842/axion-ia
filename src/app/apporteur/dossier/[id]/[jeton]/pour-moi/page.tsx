// « Pour moi » : le hub de l'apporteur (écran E-18, lot DS-14).
//
// `/apporteur/dossier/<id>/<jeton>/pour-moi` : même lien personnel que l'espace.
//   · nouveau design ET interrupteur « Pour moi » allumés, sinon → 404 neutre (la page n'existait pas avant) ;
//   · lien faux ou révoqué, dossier non signé, mode restreint → 404 neutre ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { menuMaquettePour } from "@/features/apporteurs-reseau/design-v10/interrupteur-pour-moi";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { lireVuePageEquipeV2 } from "@/features/apporteurs-reseau/page-equipe-lecture";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { VuePourMoiV10 } from "../_v10/VuePourMoiV10";
import { etatMaPageWeb } from "../_v10/pour-moi/lecture-ma-page-web";
import { Coquille, EcranEtat } from "../Coquille";
import { TEXTES } from "../textes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pour moi — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function PourMoiPage({
  params,
}: {
  params: Promise<{ id: string; jeton: string }>;
}) {
  const { id, jeton } = await params;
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
  if (!menuMaquettePour(dossier.id)) notFound();

  // Lecture jamais bloquante : si l'état de la page ne se lit pas, la tuile dit « À remplir ».
  const vue = await lireVuePageEquipeV2(dossier).catch(() => null);
  return VuePourMoiV10({
    dossier,
    etatPage: etatMaPageWeb(vue?.etat ?? "aucune"),
    contexte: {
      mode: "apporteur",
      id: dossier.id,
      jeton,
      base: `/apporteur/dossier/${dossier.id}/${jeton}`,
    },
  });
}
