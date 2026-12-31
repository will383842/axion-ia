/**
 * Messages des gabarits d'articles (il reste `commun`, lu par l'encart vidéo) : un fichier par code et par langue
 * (`src/messages/gabarits/<code>.<langue>.json`) + `commun`, fusionnés sous
 * l'espace de noms `articleGabarits` par `request.ts`. Chaque PR de gabarit
 * n'écrit que dans ses propres fichiers (aucun conflit sur `fr.json`/`en.json`).
 * Serveur seulement : l'espace de noms n'est pas dans NAMESPACES_CLIENT.
 */
export const CODES_MESSAGES_GABARITS = ["commun"] as const;

export type CodeMessagesGabarits = (typeof CODES_MESSAGES_GABARITS)[number];

export const ESPACE_MESSAGES_GABARITS = "articleGabarits";

type LangueGabarits = "fr" | "en";

const CHARGEURS: Record<
  LangueGabarits,
  Record<CodeMessagesGabarits, () => Promise<{ default: Record<string, unknown> }>>
> = {
  fr: {
    commun: () => import("../messages/gabarits/commun.fr.json"),
  },
  en: {
    commun: () => import("../messages/gabarits/commun.en.json"),
  },
};

/** `{ articleGabarits: { commun: {…} } }` pour la langue demandée. */
export async function chargerMessagesGabarits(
  locale: string,
): Promise<Record<string, Record<string, unknown>>> {
  const langue: LangueGabarits = locale === "en" ? "en" : "fr";
  const entrees = await Promise.all(
    CODES_MESSAGES_GABARITS.map(
      async (code) => [code, (await CHARGEURS[langue][code]()).default] as const,
    ),
  );
  return { [ESPACE_MESSAGES_GABARITS]: Object.fromEntries(entrees) };
}
