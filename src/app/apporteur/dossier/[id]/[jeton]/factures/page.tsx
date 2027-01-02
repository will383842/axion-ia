// « Mes factures » : les autofactures et les avoirs de l'apporteur, en LECTURE SEULE.
//
// `/apporteur/dossier/<id>/<jeton>/factures` : même lien personnel que l'espace. La page ne
// calcule rien : `lireEspaceCommissions` relit les pièces DÉJÀ écrites en base, et
// `relevesDeLEspace` les relevés mensuels envoyés. Le téléchargement reste la route sœur
// `/factures/<numero>`, qui revérifie tout. Composant SERVEUR.
//
//   · interrupteur éteint, lien faux ou révoqué, dossier non signé, mode restreint → 404 neutre ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404 ;
//   · base en panne → `error.tsx` de l'espace, jamais « 0 € » par défaut.

import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import type { Metadata } from "next";

import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { lireEspaceCommissions } from "@/features/apporteurs-reseau/espace-commissions";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { relevesDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";

import { Coquille, EcranEtat } from "../Coquille";
import { TEXTES } from "../textes";
import {
  lireEtatsPieces,
  lireMontantsPieces,
} from "@/features/apporteurs-reseau/design-v10/montants-pieces";
import { VueFacturesV10 } from "../_v10/VueFacturesV10";
import { VueFactures } from "../_vues/VueFactures";
import { reserveAvantSignature } from "../_v10/dernieres/reserve-avant-signature";
import { pageFermee, pageFermeeParLien } from "../_v10/dernieres/PageFermee";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes factures — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function FacturesPage({
  params,
}: {
  params: Promise<{ id: string; jeton: string }>;
}) {
  const { id, jeton } = await params;
  if (!mesCommissionsActive()) return pageFermeeParLien(id, jeton, "factures");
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
  const reserve = reserveAvantSignature(id, jeton, dossier);
  if (reserve) return reserve;
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
    return pageFermee(jeton, dossier, "factures");

  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const vue = await lireEspaceCommissions(
    { id: dossier.id, regimeTva: dossier.regimeTva },
    new Date(),
  );
  const releves = await relevesDeLEspace(dossier.id);

  if (espaceV10Pour(dossier.id))
    return (
      <VueFacturesV10
        dossier={dossier}
        contexte={{ mode: "apporteur", id: dossier.id, jeton, base }}
        vue={vue}
        releves={releves}
        montants={await lireMontantsPieces(dossier.id, vue.pieces)}
        etats={await lireEtatsPieces(dossier.id, vue.pieces)}
      />
    );
  return (
    <VueFactures
      dossier={dossier}
      contexte={{ mode: "apporteur", id: dossier.id, jeton, base }}
      vue={vue}
      releves={releves}
    />
  );
}
