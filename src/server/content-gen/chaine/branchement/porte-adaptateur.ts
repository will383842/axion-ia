/**
 * Adaptateur pur entre la porte qualité réelle (`porte-qualite/`) et le contrat de la chaîne
 * (`chaine/contrat-porte.ts`) : lot L4, conception du branchement § 3.2 (port `appelerPorte`).
 * Aucune entrée-sortie. N'altère AUCUN critère : il traduit seulement la forme.
 *
 *  - `contenuPorteDepuisEntree` : l'entrée de la chaîne (corps déjà assemblé par l'orchestrateur)
 *    -> `ContenuPorte`, avec la même surface que le point final de publication (`contenuDepuisSortie`) ;
 *  - `sortiePorteDepuisVerdict` : `VerdictPorte` de la porte -> `SortiePorte` de la chaîne.
 *
 * Échec fermé : un identifiant de critère inconnu de la chaîne n'est jamais rendu « ok » ; il est
 * simplement écarté (la chaîne exige B01 à B17 présents et « ok » pour autoriser quoi que ce soit).
 */

import { choisirMetaTitre } from "../../shared/titre-unique";
import { contenuDepuisSortie } from "../../porte-qualite/observation";
import { SOURCES_DISTINCTES_MIN, nombreDeSources } from "../roles/peu-de-sources";
import type { ContenuPorte, VerdictPorte as VerdictReel } from "../../porte-qualite/types";
import {
  AVERTISSEMENTS,
  estCritereBloquant,
  type EntreePorte,
  type IdCritere,
  type ResultatCritere,
  type SortiePorte,
} from "../contrat-porte";

const PREUVE_MAX = 500;

/** Sous-critères de la porte réelle (B11a, B11b, B11c) : repliés par `contrat-porte` sur leur parent. */
const SOUS_CRITERE = /^(B\d{2})[a-z]$/;

function idConnu(id: string): id is IdCritere {
  if (estCritereBloquant(id)) return true;
  if ((AVERTISSEMENTS as readonly string[]).includes(id)) return true;
  const sous = SOUS_CRITERE.exec(id);
  return sous !== null && estCritereBloquant(sous[1]);
}

/** « <p>réponse directe</p> » en tête du corps assemblé par l'orchestrateur (`corpsPourPorte`). */
function reponseDirecteDe(corps: string): string | null {
  const m = /^\s*<p>([\s\S]*?)<\/p>/.exec(corps);
  const texte = m?.[1]
    ?.replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return texte ? texte : null;
}

/**
 * Contenu à noter. Passe par `contenuDepuisSortie` pour partager, octet pour octet, la surface
 * (auteur, date, champs supplémentaires) que le point final rejouera sur la sortie persistée.
 * `null` si le corps est inexploitable : l'appelant le traite comme une erreur (échec fermé).
 */
export function contenuPorteDepuisEntree(
  entree: EntreePorte,
  contentType: string,
  maintenant: Date,
): ContenuPorte | null {
  const choix = choisirMetaTitre({
    impose: entree.metaTitreImpose,
    brief: entree.metaTitreBrief,
    question: entree.titre,
    motCle: entree.brief.requetePrincipale,
  });
  const sources = nombreDeSources(entree.dossierPreuves);
  return contenuDepuisSortie(
    contentType,
    {
      title: entree.titre,
      metaDescription: entree.metaDescription,
      // Aucun candidat valide : `""`, B11 retient avec le vrai motif du refus. Jamais de coupe.
      metaTitle: choix.metaTitle ?? "",
      ...(choix.metaTitle === null && choix.motifRejet ? { metaTitleRejet: choix.motifRejet } : {}),
      bodyHtml: entree.corps,
      directAnswer: reponseDirecteDe(entree.corps),
      primaryKeyword: entree.brief.requetePrincipale,
      ...(entree.pointCle ? { keyTakeaway: entree.pointCle } : {}),
      ...(sources < SOURCES_DISTINCTES_MIN ? { chaine: { sourcesDossier: sources } } : {}),
    },
    maintenant,
  );
}

/**
 * La porte réelle ne localise pas ses échecs. Section transmise par critère : la réponse directe
 * pour B08 ; « global » (défaut de la page entière) pour la complétude, les appels à l'action et le
 * maillage. Sans elle, `contrat-porte` abandonnait tout échec corrigeable (« non localisable »).
 */
const SECTION_PAR_CRITERE: Readonly<Record<string, string>> = {
  B08: "directAnswer",
  B10: "global",
  B11: "global",
  B13: "global",
  B16: "global",
};

export function sortiePorteDepuisVerdict(verdict: VerdictReel): SortiePorte {
  const criteres: ResultatCritere[] = [];
  for (const c of verdict.criteres) {
    if (!idConnu(c.id)) continue;
    const section = SECTION_PAR_CRITERE[c.id.replace(SOUS_CRITERE, "$1")];
    criteres.push({
      ...(section !== undefined && c.statut === "echec" ? { section } : {}),
      id: c.id,
      etat: c.statut,
      preuve: c.preuves.join(" | ").slice(0, PREUVE_MAX),
      raison: c.raison ?? "",
    });
  }
  return {
    versionPorte: verdict.versionPorte,
    verdict: verdict.verdict,
    note: verdict.note,
    criteres,
  };
}
