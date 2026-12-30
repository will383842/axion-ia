/**
 * Liens de financement / certification de formation (RNCP, France compétences,
 * OPCO, CPF) : hors sujet dans un contenu généré (article d'actualité IA), et le
 * mot « RNCP » déclenche la règle de doctrine « cpf ». Écartés à la sélection.
 * France Travail aussi : son seul nom, posé dans la section « Sources » par la plateforme,
 * déclenche la règle « financement-public » et retenait un article sain.
 *
 * Pur, sans import serveur : utilisable par `helpers.ts` et `helpers-server-safe.ts`.
 */

import type { ExternalLink } from "./types";

const HOTES_FINANCEMENT_RE =
  /(^|\.)(francecompetences\.fr|moncompteformation\.gouv\.fr|francetravail\.(?:fr|org)|opco[a-z0-9-]*\.[a-z]+|[a-z0-9-]*opco\.[a-z]+)$/i;
const MOTS_FINANCEMENT_RE =
  /\b(RNCP|OPCO|CPF|France\s+comp[ée]tences|France\s+Travail)\b|compte\s+personnel\s+de\s+formation/i;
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

const SUJET_FORMATION_RE =
  /\b(cpf|opco|rncp|rs|france competences|compte personnel de formation|certification professionnelle|financer (?:une|sa|ses|la|leur|votre) formations?|financement (?:de |d |des |du )?(?:la |une |ses )?formations?|organismes? de formation|plan de developpement des competences|formation professionnelle|qualiopi)\b/;

function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, " ");
}

/**
 * Le SUJET (titre, mot-clé) porte-t-il sur la formation ou son financement ?
 * À appeler avec titre/mot-clé, jamais avec le corps : un « formation » en
 * passant ne suffit pas. `verticaleFormation` (si fiable) suffit à lui seul.
 * Insensible aux accents et à la casse.
 */
export function sujetPorteSurFormation(
  sujet: string | undefined | null,
  verticaleFormation = false,
): boolean {
  if (verticaleFormation) return true;
  if (!sujet) return false;
  return SUJET_FORMATION_RE.test(normaliser(sujet));
}
