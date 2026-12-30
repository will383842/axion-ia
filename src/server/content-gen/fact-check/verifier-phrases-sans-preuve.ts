/**
 * Montre au vérificateur de faits déjà en place les phrases qui affirment un résultat sans chiffre
 * (`phrases-sans-preuve`), EN PLUS des affirmations habituelles et dans un appel À PART : la décision
 * rendue sur les affirmations habituelles (barrière, marqueur, couverture) ne change pas.
 *
 * Le résultat est une note. Une panne ou un plafond atteint rend « non-examinee », jamais une erreur.
 * Un seul lot par article : au-delà, les phrases en trop sont « non-examinee ».
 */

import {
  releverPhrasesSansPreuve,
  type GenrePhraseSansPreuve,
  type PhraseSansPreuve,
} from "./phrases-sans-preuve";

/** Clé de la sortie du job où ces verdicts sont gardés (JSON existant, aucune migration). */
export const CLE_PHRASES_SANS_PREUVE = "phrasesSansPreuve";

export type VerdictPhraseSansPreuve = "confirmee" | "non-confirmee" | "non-examinee";

export interface PhraseSansPreuveVerifiee {
  readonly phrase: string;
  readonly genre: GenrePhraseSansPreuve;
  readonly verdict: VerdictPhraseSansPreuve;
  readonly note?: string;
}

/** Ce que rend un appel au vérificateur (l'un ou l'autre) pour une liste de phrases. */
export interface ReponseVerificateur {
  readonly verdicts: ReadonlyMap<string, { readonly confirmee: boolean; readonly note: string }>;
  readonly coutUsd: number;
  readonly recherches: number;
}

export interface BilanPhrasesSansPreuve {
  readonly phrases: ReadonlyArray<PhraseSansPreuveVerifiee>;
  readonly coutUsd: number;
  readonly recherches: number;
}

/**
 * Même phrase des deux côtés : l'extracteur d'affirmations garde l'espace qu'une balise laisse avant
 * le point (« France Num . »), le relevé non.
 */
const cle = (phrase: string): string =>
  phrase
    .replace(/\s+/g, " ")
    .replace(/ ([,.])/g, "$1")
    .trim();

export async function verifierPhrasesSansPreuve(
  texte: string,
  /** Phrases déjà envoyées au vérificateur : jamais payées deux fois. */
  dejaEnvoyees: ReadonlySet<string>,
  tailleLot: number,
  demander: (phrases: ReadonlyArray<string>) => Promise<ReponseVerificateur>,
  /** Parmi les phrases déjà envoyées, celles qu'il a confirmées : verdict repris, rien de repayé. */
  confirmees: ReadonlySet<string> = new Set(),
): Promise<BilanPhrasesSansPreuve | null> {
  let relevees: ReadonlyArray<PhraseSansPreuve>;
  let reprises: ReadonlyArray<PhraseSansPreuve>;
  try {
    const envoyees = new Set([...dejaEnvoyees].map(cle));
    const oui = new Set([...confirmees].map(cle));
    const toutes = releverPhrasesSansPreuve(texte);
    relevees = toutes.filter((p) => !envoyees.has(cle(p.phrase)));
    reprises = toutes.filter((p) => envoyees.has(cle(p.phrase)) && oui.has(cle(p.phrase)));
  } catch {
    return null;
  }
  if (relevees.length === 0 && reprises.length === 0) return null;
  let reponse: ReponseVerificateur = { verdicts: new Map(), coutUsd: 0, recherches: 0 };
  try {
    if (relevees.length > 0) {
      reponse = await demander(relevees.slice(0, tailleLot).map((p) => p.phrase));
    }
  } catch (err) {
    console.warn(
      JSON.stringify({
        event: "phrases_sans_preuve.non_examinees",
        erreur: err instanceof Error ? err.name : "inconnue",
      }),
    );
  }
  const dejaConfirmees = reprises.map((p) => ({
    phrase: p.phrase,
    genre: p.genre,
    verdict: "confirmee" as const,
  }));
  return {
    phrases: [
      ...dejaConfirmees,
      ...relevees.map((p): PhraseSansPreuveVerifiee => {
        const v = reponse.verdicts.get(p.phrase);
        return {
          phrase: p.phrase,
          genre: p.genre,
          verdict: !v ? "non-examinee" : v.confirmee ? "confirmee" : "non-confirmee",
          ...(v?.note ? { note: v.note.slice(0, 300) } : {}),
        };
      }),
    ],
    coutUsd: reponse.coutUsd,
    recherches: reponse.recherches,
  };
}

const VERDICTS: ReadonlySet<unknown> = new Set(["confirmee", "non-confirmee", "non-examinee"]);

/** Verdicts gardés dans la sortie d'un job ; tout élément de forme inattendue est ignoré. */
export function lirePhrasesVerifiees(sortie: unknown): ReadonlyArray<PhraseSansPreuveVerifiee> {
  const liste =
    typeof sortie === "object" && sortie !== null
      ? (sortie as Record<string, unknown>)[CLE_PHRASES_SANS_PREUVE]
      : undefined;
  if (!Array.isArray(liste)) return [];
  return (liste as unknown[]).filter((x): x is PhraseSansPreuveVerifiee => {
    if (typeof x !== "object" || x === null) return false;
    const p = x as Record<string, unknown>;
    return typeof p["phrase"] === "string" && VERDICTS.has(p["verdict"]);
  });
}
