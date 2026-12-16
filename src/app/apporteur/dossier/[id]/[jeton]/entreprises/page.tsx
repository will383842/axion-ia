// « Mes entreprises » : la déclaration d'une entreprise et la liste de SES déclarations.
//
// `/apporteur/dossier/<id>/<jeton>/entreprises` : même lien personnel que l'espace. Le
// formulaire est déplacé ici depuis la page d'accueil ; il actualise cette page
// (`router.refresh()`), qui relit alors les déclarations de l'apporteur.
//
//   · lien faux ou révoqué, dossier non signé, mode restreint → 404 neutre ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { VueEntreprisesV10 } from "../_v10/VueEntreprisesV10";
import { VueEntreprises } from "../_vues/VueEntreprises";
import { Coquille, EcranEtat } from "../Coquille";
import { DeclarationEntreprise } from "../DeclarationEntreprise";
import { TEXTES } from "../textes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes entreprises — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function EntreprisesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<{ etat?: string }>;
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

  if (espaceV10Pour(dossier.id))
    return await VueEntreprisesV10({
      dossier,
      etat: (await searchParams)?.etat,
      contexte: {
        mode: "apporteur",
        id: dossier.id,
        jeton,
        base: `/apporteur/dossier/${dossier.id}/${jeton}`,
      },
      declaration: (l) => <DeclarationEntreprise id={dossier.id} jeton={jeton} lignesComment={l} />,
    }); // V10 : interrupteur éteint = ce fichier tel quel

  // Appelée comme une fonction (et non montée en JSX) : la page rend l'arbre déjà résolu.
  return await VueEntreprises({
    dossier,
    declaration: (lignesComment) => (
      <DeclarationEntreprise id={dossier.id} jeton={jeton} lignesComment={lignesComment} />
    ),
    contexte: {
      mode: "apporteur",
      id: dossier.id,
      jeton,
      base: `/apporteur/dossier/${dossier.id}/${jeton}`,
    },
  });
}
