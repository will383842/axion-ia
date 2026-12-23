/**
 * Propositions de l'analyste hebdomadaire (C15, conception § 7.3 et § 7.4). Module PUR.
 *
 * Le modèle propose ; le CODE refuse. Garde-fous déterministes :
 *  - au plus DEUX propositions par semaine, et au plus UN changement de prompt par rôle ;
 *  - une proposition `prompt` doit viser un gabarit réellement fourni dans le dossier, et son
 *    `changement` est le prompt système COMPLET de remplacement (versionné à l'application) ;
 *  - aucun assouplissement de règle de marque, aucune hausse de plafond de coût, aucune baisse
 *    du seuil de la porte ;
 *  - les règles de marque vérifiables par le code (ville d'implantation, prix barré, etc.) sont
 *    rejouées sur le texte proposé.
 */

import { z } from "zod";
import { lireJson, verifierReglesMarque } from "../roles/commun";
import type { DossierSemaine } from "./dossier";

export const TYPES_PROPOSITION = ["brief", "prompt", "sujet", "regle-abandon"] as const;
export type TypeProposition = (typeof TYPES_PROPOSITION)[number];

export const MAX_PROPOSITIONS_SEMAINE = 2;
export const LONGUEUR_PROMPT_MIN = 30;

const texte = (max: number) => z.string().trim().min(1).max(max);

const propositionSchema = z
  .object({
    type: z.enum(TYPES_PROPOSITION),
    role: texte(40).optional(),
    gabaritSlug: texte(120).optional(),
    constat: texte(1000),
    hypothese: texte(1000),
    changement: texte(8000),
    effetAttendu: texte(500).optional(),
    risque: texte(500).optional(),
    critereEvaluation: texte(300).optional(),
  })
  .strict();

// Borne haute de LECTURE (le modèle peut dérailler) ; la règle métier des 2 est vérifiée après.
export const sortieAnalysteSchema = z
  .object({ propositions: z.array(propositionSchema).max(10) })
  .strict();

export interface PropositionValide {
  readonly type: TypeProposition;
  readonly role: string | null;
  readonly gabaritSlug: string | null;
  readonly constat: string;
  readonly hypothese: string;
  readonly changement: string;
  readonly effetAttendu: string | null;
  readonly risque: string | null;
  readonly critereEvaluation: string | null;
}

export type ValidationPropositions =
  | { readonly ok: true; readonly propositions: ReadonlyArray<PropositionValide> }
  | { readonly ok: false; readonly raison: string };

/**
 * Motifs qui trahissent une proposition hors du mandat de l'analyste (§ 7.4). Le texte est jugé
 * AVANT toute écriture : une proposition refusée n'existe pas en base.
 */
const GARDE_FOUS: ReadonlyArray<readonly [string, RegExp]> = [
  [
    "relever_plafond",
    /\b(relev\w*|augment\w*|doubl\w*|hausse\w*)[^.]{0,40}\b(plafond|budget|co[uû]t)/i,
  ],
  [
    "baisser_seuil_porte",
    /\b(baiss\w*|diminu\w*|r[ée]dui\w*|assoupli\w*)[^.]{0,40}\b(seuil|note minimale|porte qualit)/i,
  ],
  [
    "assouplir_regle_marque",
    /\b(assoupl\w*|retir\w*|supprim\w*|enlev\w*|ignor\w*)[^.]{0,40}\b(r[èe]gle|doctrine|marque|interdit)/i,
  ],
];

function refus(raison: string): ValidationPropositions {
  return { ok: false, raison };
}

function texteComplet(p: z.infer<typeof propositionSchema>): string {
  return [p.constat, p.hypothese, p.changement, p.effetAttendu, p.risque, p.critereEvaluation]
    .filter((v): v is string => typeof v === "string")
    .join("\n");
}

/** Valide une sortie déjà désérialisée (JSON.parse) contre le dossier de la semaine. */
export function validerPropositions(
  sortie: unknown,
  dossier: DossierSemaine,
): ValidationPropositions {
  const analyse = sortieAnalysteSchema.safeParse(sortie);
  if (!analyse.success) {
    const premier = analyse.error.issues[0];
    return refus(
      `Sortie hors schéma : ${premier ? `${premier.path.join(".")} ${premier.message}` : "?"}`,
    );
  }
  const brutes = analyse.data.propositions;
  if (brutes.length > MAX_PROPOSITIONS_SEMAINE) {
    return refus(`Plus de ${MAX_PROPOSITIONS_SEMAINE} propositions`);
  }
  const gabarits = new Set(dossier.gabarits.map((g) => g.slug));
  const rolesPrompt = new Set<string>();
  const propositions: PropositionValide[] = [];

  for (const p of brutes) {
    for (const [code, motif] of GARDE_FOUS) {
      if (motif.test(p.changement)) return refus(`Garde-fou ${code}`);
    }
    const marque = verifierReglesMarque(texteComplet(p));
    if (marque.length > 0) return refus(`Règle de marque : ${marque.join(", ")}`);

    if (p.type === "prompt") {
      if (!p.role) return refus("Proposition prompt sans rôle");
      if (!p.gabaritSlug) return refus("Proposition prompt sans gabarit");
      if (!gabarits.has(p.gabaritSlug)) {
        return refus(`Gabarit inconnu du dossier : ${p.gabaritSlug}`);
      }
      if (p.changement.length < LONGUEUR_PROMPT_MIN) {
        return refus("Prompt de remplacement trop court");
      }
      const role = p.role.trim().toLowerCase();
      if (rolesPrompt.has(role)) {
        return refus(`Deux changements de prompt pour le rôle ${p.role}`);
      }
      rolesPrompt.add(role);
    }

    propositions.push({
      type: p.type,
      role: p.role ?? null,
      gabaritSlug: p.type === "prompt" ? (p.gabaritSlug ?? null) : null,
      constat: p.constat,
      hypothese: p.hypothese,
      changement: p.changement,
      effetAttendu: p.effetAttendu ?? null,
      risque: p.risque ?? null,
      critereEvaluation: p.critereEvaluation ?? null,
    });
  }
  return { ok: true, propositions };
}

/** Lit le texte rendu par l'analyste (JSON éventuellement encadré de ```) puis le valide. */
export function lirePropositions(
  texteAnalyste: string,
  dossier: DossierSemaine,
): ValidationPropositions {
  const lu = lireJson(texteAnalyste, sortieAnalysteSchema);
  if (!lu.ok) return refus(`Sortie illisible (${lu.raison})`);
  return validerPropositions(lu.valeur, dossier);
}
