/** SUJ-S5 : mots-clés par problème (temps, coût). Amorcés seulement si `SUJETS_MOTS_CLES_PROBLEMES_ENABLED`. */
import type { KeywordSeed, KeywordModule, KeywordCible, KeywordIntent } from "./types";

const URL_PAR_MODULE: Partial<Record<KeywordModule, string>> = {
  audit: "/fr/audit",
  "interventions-formations": "/fr/formations",
  implementation: "/fr/implementation",
};

type Ligne = readonly [string, KeywordModule, KeywordCible, KeywordIntent];

const LIGNES: ReadonlyArray<Ligne> = [
  ["gagner du temps sur les devis avec l'IA en TPE", "implementation", "tpe", "benefice"],
  [
    "gagner du temps sur les comptes rendus avec l'IA",
    "interventions-formations",
    "toutes-cibles",
    "benefice",
  ],
  ["réduire le temps de saisie administrative avec l'IA", "implementation", "pme", "benefice"],
  [
    "trop de temps passé sur les e-mails : ce que l'IA change",
    "interventions-formations",
    "pme",
    "benefice",
  ],
  [
    "relances de factures : gagner du temps avec l'automatisation",
    "implementation",
    "pme",
    "benefice",
  ],
  [
    "réponses aux usagers : gagner du temps avec l'IA en mairie",
    "implementation",
    "collectivite-mairie",
    "benefice",
  ],
  [
    "comptes rendus d'association : gagner du temps avec l'IA",
    "interventions-formations",
    "association-professionnelle",
    "benefice",
  ],
  ["réduire le coût des tâches répétitives avec l'IA en PME", "audit", "pme", "benefice"],
  ["coût des erreurs de ressaisie : automatiser avec l'IA", "implementation", "pme", "benefice"],
  ["combien de temps perdu en ressaisie : l'audit IA pour le mesurer", "audit", "tpe", "benefice"],
  ["maîtriser le coût d'un projet IA en TPE", "audit", "tpe", "benefice"],
  [
    "charges administratives : les alléger avec l'automatisation",
    "implementation",
    "pme",
    "benefice",
  ],
];

export const KW_S5_PROBLEMES: readonly KeywordSeed[] = LIGNES.map(
  ([keyword, module, cible, intent]) => ({
    keyword,
    module,
    cible,
    intent,
    priorite: 2,
    niveau: 3,
    urlCible: URL_PAR_MODULE[module] ?? "/fr/audit",
  }),
);
