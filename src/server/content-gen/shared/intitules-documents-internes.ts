/**
 * Intitulés des documents internes d'Axion-IA, DÉRIVÉS des valeurs `source` des fichiers kb
 * (les mêmes six inventaires que `chatbot/ingestion/seed-sources.ts`). Une nouvelle fiche kb
 * citant « Axion-IA — <intitulé> » est donc couverte sans toucher au motif.
 *
 * Serveur uniquement.
 */
import { KB_AUDITS, type KbFact } from "@/server/content-gen/kb/audits";
import { KB_INTERVENTIONS_FORMATIONS } from "@/server/content-gen/kb/interventions-formations";
import { KB_UN_A_UN } from "@/server/content-gen/kb/un-a-un";
import { KB_IMPLEMENTATIONS } from "@/server/content-gen/kb/implementations";
import { KB_SITES_WEB_AUGMENTES } from "@/server/content-gen/kb/sites-web-augmentes";
import { KB_VILLES_ALL } from "@/server/content-gen/kb/villes-facts";

/** Une source kb qui commence par « Axion-IA » (trait d'union U+002D, U+2010 ou U+2011). */
export const DEBUT_SOURCE_AXION_RE = /^\s*Axion[-\u2010\u2011]IA\b/i;

const SOURCE_AXION_RE = /^\s*Axion[-\u2010\u2011]IA\s*[—–\u2010\u2011,:;-]\s*(.+?)\s*$/i;

/** Intitulés (sans le préfixe « Axion-IA — »), uniques, du plus long au plus court. */
export function intitulesDocumentsInternes(
  faits: ReadonlyArray<KbFact> = [
    ...KB_AUDITS,
    ...KB_INTERVENTIONS_FORMATIONS,
    ...KB_UN_A_UN,
    ...KB_IMPLEMENTATIONS,
    ...KB_SITES_WEB_AUGMENTES,
    ...KB_VILLES_ALL,
  ],
): string[] {
  const out = new Set<string>();
  for (const f of faits) {
    const m = SOURCE_AXION_RE.exec(f.source ?? "");
    const titre = m?.[1];
    // Un intitulé qui porte une parenthèse sortirait du motif « sans autre parenthèse ».
    if (titre && titre.length >= 4 && !/[()<>]/.test(titre)) out.add(titre);
  }
  return [...out].sort((a, b) => b.length - a.length);
}
