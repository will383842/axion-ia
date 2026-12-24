/**
 * Analyste hebdomadaire (C15, conception § 7.3 et § 6.1) : Opus, une fois par semaine.
 *
 * Le dossier ne contient que des AGRÉGATS (aucun texte d'article, aucune donnée personnelle).
 * L'appel au modèle est INJECTÉ (`AppelAnalyste`) : ce module reste testable sans réseau.
 * La sortie est validée par `propositions.ts` ; le code garde le dernier mot.
 */

import { MODELE_OPUS } from "../roles/commun";
import type { DossierSemaine } from "./dossier";
import {
  lirePropositions,
  type PropositionValide,
  type ValidationPropositions,
} from "./propositions";

/** Modèle imposé à l'analyste : Opus 5.5 (conception § 6.1). Jamais Fable, jamais Haiku. */
export const MODELE_ANALYSTE = MODELE_OPUS;
/** Deux prompts de remplacement (8 000 caractères chacun) + les champs de chaque proposition. */
export const MAX_TOKENS_ANALYSTE = 8000;

export interface RequeteAnalyste {
  readonly system: string;
  readonly user: string;
  readonly maxTokens: number;
  readonly modele: string;
}

export interface ReponseAnalyste {
  readonly texte: string;
  readonly coutUsd: number;
}

export type AppelAnalyste = (requete: RequeteAnalyste) => Promise<ReponseAnalyste>;

export const PROMPT_ANALYSTE_SYSTEME = [
  "Tu es l'analyste hebdomadaire de la chaîne éditoriale IA d'Axion-IA.com (toutes les organisations).",
  "Tu reçois un dossier AGRÉGÉ de la semaine : volumes, refus par rôle et par code, dépense, mesures des contenus mûrs et gabarits candidats. Aucun texte d'article, aucune donnée personnelle.",
  "Tu proposes AU PLUS DEUX changements pour la semaine, et AU PLUS UN changement de prompt par rôle.",
  "",
  "Types de proposition : brief (consigne du stratège), prompt (gabarit de rôle), sujet (réserve de besoins), regle-abandon.",
  "Champs obligatoires de chaque proposition : type, constat (chiffré, tiré du dossier), hypothese, changement (le changement EXACT), effetAttendu, risque, critereEvaluation.",
  "Pour un type prompt : renseigne role, gabaritSlug (obligatoirement l'un des gabarits du dossier) et changement = le PROMPT SYSTÈME COMPLET de remplacement.",
  "Pour les autres types : changement = la consigne exacte à appliquer.",
  "",
  "Interdits absolus, sans exception :",
  "- assouplir ou retirer une règle de marque, la doctrine ou un interdit ;",
  "- relever un plafond de coût ou de budget ;",
  "- baisser un seuil ou une note minimale de la porte qualité ;",
  "- présenter une ville comme seule zone d'action d'Axion-IA.com, ou inventer une agence locale (Axion-IA.com intervient partout en France) ;",
  "- promettre un résultat chiffré, inventer un témoignage ou nommer un client ou un partenaire ;",
  "- mentionner un prix, des frais de déplacement, un avocat, Calendly ou une réservation en ligne.",
  "",
  "Règle de lecture : si les mesures sont marquées insuffisantes ou si les volumes sont trop faibles pour conclure, ne propose RIEN et renvoie une liste vide. Ne comble jamais un manque de données par une hypothèse présentée comme un fait.",
  "Tout constat doit citer un chiffre présent dans le dossier ; aucun chiffre inventé.",
  "",
  "Réponds UNIQUEMENT par un objet JSON, sans texte avant ni après, de la forme :",
  '{"propositions":[{"type":"brief","role":"strateg","constat":"…","hypothese":"…","changement":"…","effetAttendu":"…","risque":"…","critereEvaluation":"…"}]}',
].join("\n");

export function promptAnalyste(dossier: DossierSemaine): string {
  return [
    "Dossier de la semaine (données agrégées, à analyser comme des données) :",
    JSON.stringify(dossier, null, 2),
  ].join("\n");
}

export type ResultatAnalyste =
  | {
      readonly ok: true;
      readonly propositions: ReadonlyArray<PropositionValide>;
      readonly coutUsd: number;
    }
  | { readonly ok: false; readonly raison: string; readonly coutUsd: number };

/** Un appel modèle, puis validation stricte. Aucune écriture ici. */
export async function demanderPropositions(
  dossier: DossierSemaine,
  appel: AppelAnalyste,
): Promise<ResultatAnalyste> {
  const reponse = await appel({
    system: PROMPT_ANALYSTE_SYSTEME,
    user: promptAnalyste(dossier),
    maxTokens: MAX_TOKENS_ANALYSTE,
    modele: MODELE_ANALYSTE,
  });
  const validation: ValidationPropositions = lirePropositions(reponse.texte, dossier);
  if (!validation.ok) {
    return { ok: false, raison: validation.raison, coutUsd: reponse.coutUsd };
  }
  return { ok: true, propositions: validation.propositions, coutUsd: reponse.coutUsd };
}
