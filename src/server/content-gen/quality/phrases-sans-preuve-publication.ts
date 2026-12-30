/**
 * Promesses de résultat et clients nommés sans preuve, au moment de publier (défauts 1 et 2).
 *
 * Publication SANS relecture humaine : une telle phrase garde l'article « à relire ». Échec fermé, le
 * vérificateur ne libère qu'UN cas : un client nommé dont le paragraphe porte un lien du catalogue ET
 * que le vérificateur a confirmé. Une promesse n'est jamais libérée.
 *
 * Publication AVEC relecture humaine : une simple note, qui ne bloque ni l'approbation, ni « Publier
 * quand même », ni l'écriture. L'appelant ne lit `retenueSansRelecture` que sans `reviewedBy`.
 * Module PUR.
 */

import {
  phrasesSansPreuveDeLaSortie,
  type GenrePhraseSansPreuve,
  type PhraseSansPreuve,
} from "../fact-check/phrases-sans-preuve";
import { lirePhrasesVerifiees } from "../fact-check/verifier-phrases-sans-preuve";

export interface EntreePhrasesSansPreuve {
  readonly contentType: string;
  readonly output: unknown;
  readonly inputPayload: unknown;
}

const LIBELLE: Readonly<Record<GenrePhraseSansPreuve, string>> = {
  promesse: "Promesse de résultat",
  "client-nomme": "Client ou personne nommés avec un résultat",
};
const PHRASES_CITEES = 3;

/** Texte de la dépêche : pour une actualité seulement. */
export function texteDepeche(e: EntreePhrasesSansPreuve): string {
  if (e.contentType !== "blog_from_rss") return "";
  if (typeof e.inputPayload !== "object" || e.inputPayload === null) return "";
  const p = e.inputPayload as Record<string, unknown>;
  return ["rssTitle", "rssContent", "rssDescription"]
    .map((k) => p[k])
    .filter((v): v is string => typeof v === "string")
    .join(" ");
}

function phrasesARelire(e: EntreePhrasesSansPreuve): ReadonlyArray<PhraseSansPreuve> {
  const texteSource = texteDepeche(e);
  const confirmees = new Set(
    lirePhrasesVerifiees(e.output)
      .filter((p) => p.verdict === "confirmee")
      .map((p) => p.phrase),
  );
  return phrasesSansPreuveDeLaSortie(e.output, texteSource ? { texteSource } : {}).filter(
    (p) => !(p.genre === "client-nomme" && p.sourcee && confirmees.has(p.phrase)),
  );
}

function lister(phrases: ReadonlyArray<PhraseSansPreuve>): string {
  const cites = phrases
    .slice(0, PHRASES_CITEES)
    .map((p) => `${LIBELLE[p.genre]} : « ${p.phrase} »`)
    .join(" ; ");
  const reste = phrases.length - PHRASES_CITEES;
  return reste > 0 ? `${cites} ; et ${reste} autre${reste > 1 ? "s" : ""}` : cites;
}

/** Motif en français si l'article doit rester à relire, sinon `null`. */
export function retenueSansRelecture(e: EntreePhrasesSansPreuve): string | null {
  const phrases = phrasesARelire(e);
  if (phrases.length === 0) return null;
  return `[phrase sans preuve] article gardé à relire. ${lister(phrases)}. Rien ne le prouve dans l'article : approuvez-le si c'est vrai, sinon corrigez ou écartez-le.`;
}

/** Note pour la personne qui relit, sinon `null`. Ne bloque rien. */
export function noteDeRelecture(e: EntreePhrasesSansPreuve): string | null {
  const phrases = phrasesARelire(e);
  if (phrases.length === 0) return null;
  return `[phrase sans preuve] à vérifier, n'empêche pas d'approuver. ${lister(phrases)}.`;
}
