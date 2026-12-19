/**
 * Liens de financement / certification de formation (RNCP, France compétences,
 * OPCO, CPF) : hors sujet dans un contenu généré (article d'actualité IA), et le
 * mot « RNCP » déclenche la règle de doctrine « cpf ». Écartés à la sélection.
 *
 * Pur, sans import serveur : utilisable par `helpers.ts` et `helpers-server-safe.ts`.
 */

import type { ExternalLink } from "./types";

const HOTES_FINANCEMENT_RE =
  /(^|\.)(francecompetences\.fr|moncompteformation\.gouv\.fr|opco[a-z0-9-]*\.[a-z]+|[a-z0-9-]*opco\.[a-z]+)$/i;
const MOTS_FINANCEMENT_RE =
  /\b(RNCP|OPCO|CPF|France\s+comp[ée]tences)\b|compte\s+personnel\s+de\s+formation/i;
const TOPICS_FINANCEMENT = new Set(["rncp", "cpf", "opco", "financement-formation"]);

export function estLienFinancementFormation(
  link: Pick<ExternalLink, "url" | "title" | "topics">,
): boolean {
  try {
    if (HOTES_FINANCEMENT_RE.test(new URL(link.url).hostname)) return true;
  } catch {
    // URL illisible : on se rabat sur le titre et les thèmes.
  }
  if ((link.topics ?? []).some((t) => TOPICS_FINANCEMENT.has(t.toLowerCase()))) return true;
  return MOTS_FINANCEMENT_RE.test(link.title ?? "");
}
