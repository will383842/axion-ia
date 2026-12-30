/**
 * Depuis cet instant, toute convocation et tout livret PRODUITS portent la phrase sur l'espace client de
 * l'employeur (`content/information-espace-client.ts`). La pièce ne garde pas la version de son gabarit :
 * seule sa date de production le dit. Arrondie vers le tard après la mise en ligne du texte (28/12, 15 h 35
 * UTC) : minuit à Paris. Une pièce produite entre les deux est tenue pour ne pas la porter.
 *
 * ⚠️ Retirer un jour la phrase du gabarit obligerait à revoir cette règle.
 */
export const MENTION_ESPACE_CLIENT_DEPUIS = new Date("2026-12-28T23:00:00Z");
