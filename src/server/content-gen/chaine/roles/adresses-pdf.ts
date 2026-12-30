/**
 * PDF et lecture web (module pur). `max_content_tokens` de web_fetch borne le TEXTE, pas les PDF, et le
 * filtrage de domaines ne compare que des hôtes : « *.pdf » ne peut pas être bloqué par réglage. Un seul
 * gros PDF peut donc coûter plus d'un dollar (essai du 29/12/2026 : 548 234 jetons écrits en cache).
 * Le modèle est prié de ne pas les ouvrir ; un PDF lu malgré tout reste exploité.
 */

/**
 * Hôtes dont la lecture est refusée à l'outil (`blocked_domains`, sous-domaines compris). Liste COURTE :
 * seulement des sites qui ne servent, pour nos sujets, que de très gros PDF.
 * anc.gouv.fr : Autorité des normes comptables, recueils du plan comptable de plusieurs centaines de pages.
 */
export const HOTES_PDF_LOURDS: ReadonlyArray<string> = ["anc.gouv.fr"];

/** Vrai pour une adresse qui finit par « .pdf », ou porte « .pdf » suivi de « ? » (ancre ignorée). */
export function estAdressePdf(url: string): boolean {
  return /\.pdf(\?|$)/i.test(url.trim().replace(/#.*$/, ""));
}

/** Vrai quand l'hôte de l'adresse est dans la liste bloquée (ou en est un sous-domaine). */
export function estHoteBloque(url: string): boolean {
  let hote: string;
  try {
    hote = new URL(url).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return false;
  }
  return HOTES_PDF_LOURDS.some((h) => hote === h || hote.endsWith(`.${h}`));
}

/** Consigne commune au collecteur et au stratège. */
export const CONSIGNE_PDF = `N'ouvre PAS de PDF avec web_fetch (adresse finissant par .pdf, ou .pdf suivi de ?) : sa lecture coûte trop cher. Préfère la page web qui présente le document, ou un autre site officiel. Sites qui ne s'ouvrent pas : ${HOTES_PDF_LOURDS.join(", ")}.`;
