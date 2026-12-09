// « Challenge » : la règle d'un challenge publié, et RIEN D'AUTRE.
//
// `/apporteur/dossier/<id>/<jeton>/challenge` : même lien personnel que l'espace. Un challenge
// est une invitation libre : aucun nombre personnel, aucune barre, aucun « N sur M », aucun
// délai restant, aucune mise en ordre. La vue ne contient que la règle publiée (voir
// `EncartChallenge`). Composant SERVEUR, zéro JavaScript client.
//
//   · interrupteur éteint, lien faux ou révoqué, dossier non signé, mode restreint → 404 neutre ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { lireAffichePourEspace } from "./EncartChallenge";
import { Coquille, EcranEtat } from "../Coquille";
import { EspaceCadre } from "../EspaceCadre";
import { TEXTES } from "../textes";
import { VueChallenge } from "../_vues/VueChallenge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Challenge — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

const TITRE = "Challenge";

export default async function ChallengePage({
  params,
}: {
  params: Promise<{ id: string; jeton: string }>;
}) {
  const { id, jeton } = await params;
  if (!challengesEspaceActifs()) notFound();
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
  const affiche = await lireAffichePourEspace();

  return (
    <EspaceCadre
      actif="challenge"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      titre={TITRE}
    >
      <VueChallenge ctx={{ mode: "apporteur", id: dossier.id, jeton, base }} affiche={affiche} />
    </EspaceCadre>
  );
}
