// Le DOSSIER EN LIGNE d'un apporteur du réseau (démarrage manuel, 2026-10-05).
//
// `/apporteur/dossier/<apporteurId>/<jeton>` : le lien personnel envoyé par e-mail
// (`urlDossier`). Page racine hors `[locale]`, comme le questionnaire en ligne.
//
//   · lien faux, révoqué, dossier inconnu, refusé ou résilié → la MÊME page neutre,
//     statut 404 (`not-found.tsx`) : rien ne dit lequel ;
//   · dossier en cours ou à compléter → le parcours en 4 étapes (`DossierEnLigne`) ;
//   · à vérifier → « Dossier reçu », plus rien ne se modifie ;
//   · signé → l'ACCUEIL de l'espace (`EspaceCadre`, onglet « Accueil ») : les alertes en
//     haut (préavis de résiliation, attestations de vigilance — URSSAF, extrait
//     d'immatriculation — demandées à 5 000 € puis tous les 6 mois, avec leur dépôt), le
//     héros « Déclarer une entreprise », les vignettes, le mini-graphique des versements,
//     les dernières nouvelles, le challenge, le compte bancaire et le contrat signé. La
//     déclaration d'entreprise (art. 3.2), SES déclarations, les documents, la grille et
//     les outils vivent sur leurs propres onglets : l'accueil ne porte plus ces liens, la
//     navigation les remplace.
//
// Rendu à la demande (`force-dynamic`), jamais au build : `lireDossierParLien` refuse
// lui-même la base factice (contrat `stub.invalid`, `AGENTS.md`).

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { etatLienDossier, lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import {
  espaceV10Actif,
  espaceV10Pour,
} from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";

import { LienNeFonctionnePlus } from "./_v10/acces/LienNeFonctionnePlus";
import { signatureNouvelle } from "./_v10/dernieres/Signature";
import { VueEspaceFermeV10 } from "./_v10/VueEspaceFermeV10";
import { VueAccueilV10 } from "./_v10/VueAccueilV10";
import { LienExpire } from "./LienExpire";
import { VueAccueil } from "./_vues/VueAccueil";
import type { ContexteEspace } from "./_vues/contexte";
import { Coquille, EcranEtat } from "./Coquille";
import { TEXTES } from "./textes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Votre dossier d'apporteur — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<{ email?: string | string[] }>;
}

export default async function DossierApporteurPage({ params, searchParams }: PageProps) {
  const { id, jeton } = await params;
  const brut = (await searchParams)?.email;
  const codeEmail = typeof brut === "string" ? brut.slice(0, 20) : undefined;
  // Le lien d'EXEMPLE de l'aperçu de la console : un écran qui le dit, jamais un 404.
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
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier) {
    // Lien VALIDE mais plus de 30 jours après le dernier envoi : on propose d'en recevoir un
    // nouveau. Faux, mal formé, ancien : 404 neutre (rien ne dit lequel).
    const etat = await etatLienDossier(id, jeton);
    if (typeof etat === "object" && "expire" in etat)
      return espaceV10Actif() ? (
        <LienNeFonctionnePlus id={id} jeton={jeton} />
      ) : (
        <LienExpire id={id} jeton={jeton} />
      );
    notFound();
  }
  // Mode restreint (retiré ou résilié, argent en jeu) : la vue l'affiche. Fermé : 404 neutre.
  if (!dossier.restreint && etatDeLaPage(dossier.statut) === "neutre") notFound();
  // Appelée comme une fonction (et non montée en JSX) : la page rend l'arbre déjà résolu.
  const contexte: ContexteEspace = {
    mode: "apporteur",
    id: dossier.id,
    jeton,
    base: `/apporteur/dossier/${dossier.id}/${jeton}`,
  };
  // Contrat terminé ou fiche retirée, nouvel espace : l'écran au style choisi (éteint = `VueAccueil`).
  if (dossier.restreint && espaceV10Pour(dossier.id))
    return await VueEspaceFermeV10({
      dossier,
      contexte: { ...contexte, mode: "apporteur", jeton },
    });
  if (espaceV10Pour(dossier.id) && !dossier.restreint && etatDeLaPage(dossier.statut) === "signe")
    return await VueAccueilV10({ dossier, contexte, ...(codeEmail ? { codeEmail } : {}) }); // V10 : interrupteur éteint = ce fichier tel quel
  return await VueAccueil({
    dossier,
    ...(codeEmail !== undefined ? { codeEmail } : {}),
    contexte,
    ...(espaceV10Pour(dossier.id) ? { signature: signatureNouvelle(dossier.id, jeton) } : {}),
  });
}
