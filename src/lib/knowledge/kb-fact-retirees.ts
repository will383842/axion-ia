/**
 * P-technique-4 — fiches `kb-fact` retirées : liens internes restants et redirections d'essai.
 *
 * Module pur (aucune base). Une fiche retirée reste en 404, sauf équivalent RÉEL (même
 * sujet, même intention). Le thème témoin `ua` (un-à-un) n'a volontairement aucune entrée : on compare les deux avant d'étendre.
 *
 * ÉTEINT par défaut : `KB_FACT_REDIRECTIONS_ESSAI=true` pour activer.
 */

/** Slug public retiré → slug public de la fiche équivalente. */
export const REDIRECTIONS_KB_FACT_ESSAI: Readonly<Record<string, string>> = {
  // Analyse d'impact (DPIA) obligatoire pour un traitement IA.
  "kb-fact-audit-022-fr": "kb-fact-audit-004-fr",
  // Audit de gouvernance des données : cartographie des jeux de données.
  "kb-fact-audit-015-fr": "kb-fact-audit-011-fr",
  // Projection Gartner : 80 % des entreprises et IA générative à l'horizon 2026.
  "kb-fact-impl-013-fr": "kb-fact-roi-ia-003-fr",
};

/** Cible de l'essai pour un slug retiré, ou `null` (drapeau éteint ou pas d'équivalent). */
export function cibleKbFactRetiree(
  slug: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): string | null {
  if (env["KB_FACT_REDIRECTIONS_ESSAI"] !== "true") return null;
  if (!Object.hasOwn(REDIRECTIONS_KB_FACT_ESSAI, slug)) return null;
  return REDIRECTIONS_KB_FACT_ESSAI[slug] ?? null;
}

export interface TexteAExaminer {
  readonly origine: string;
  readonly texte: string;
}

export interface LienRetire {
  readonly origine: string;
  readonly ligne: number;
  readonly slug: string;
}

const LIEN_KB_FACT = /(?:connaissances|knowledge)\/(kb-fact-([a-z0-9-]*\d)(?:-(?:fr|en))?)/g;

/**
 * Liens internes pointant une fiche `kb-fact` absente du code. `idsConserves` : les `id`
 * de toutes les fiches encore présentes dans les fichiers de la base de connaissances.
 */
export function listerLiensKbFactRetirees(
  textes: ReadonlyArray<TexteAExaminer>,
  idsConserves: ReadonlySet<string>,
): LienRetire[] {
  const liens: LienRetire[] = [];
  for (const { origine, texte } of textes) {
    texte.split("\n").forEach((contenu, i) => {
      for (const trouve of contenu.matchAll(LIEN_KB_FACT)) {
        const [, slug, id] = trouve;
        if (slug && id && !idsConserves.has(id)) liens.push({ origine, ligne: i + 1, slug });
      }
    });
  }
  return liens;
}
