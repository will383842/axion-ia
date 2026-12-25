/**
 * Actions groupées de la relecture : lecture stricte du score saisi.
 * Module pur (sans « use server ») : l'écran et le serveur s'en servent tous deux,
 * et le serveur revérifie toujours la saisie.
 */

export const MESSAGE_SCORE_INVALIDE = "Indiquez un score entre 0 et 100. Rien n'a été modifié.";

export type ScoreLu =
  { readonly ok: true; readonly score: number } | { readonly ok: false; readonly message: string };

/** Résultat renvoyé à l'écran : un refus métier est RENVOYÉ, jamais levé. */
export type ResultatGroupe =
  | { readonly ok: true; readonly message: string }
  | { readonly ok: false; readonly message: string };

/** N'accepte qu'un entier de 0 à 100. Vide, espaces, décimal, texte, hors bornes, absent : refus. */
export function lireScoreSaisi(valeur: unknown): ScoreLu {
  if (typeof valeur !== "string" && typeof valeur !== "number") {
    return { ok: false, message: MESSAGE_SCORE_INVALIDE };
  }
  const texte = String(valeur).trim();
  if (!/^\d{1,3}$/.test(texte)) return { ok: false, message: MESSAGE_SCORE_INVALIDE };
  const score = Number(texte);
  if (score > 100) return { ok: false, message: MESSAGE_SCORE_INVALIDE };
  return { ok: true, score };
}

export const MESSAGE_AUCUN_ARTICLE = "Aucun article ne correspond à ce score.";

export const MESSAGE_AUCUN_APPROUVE =
  "Aucun article approuvé : soit aucun n'atteint ce score, soit ils demandent une relecture individuelle ou n'ont pas pu partir en publication.";

export function phraseApprobation(nombre: number): string {
  if (nombre <= 0) return MESSAGE_AUCUN_APPROUVE;
  const accord = nombre > 1 ? "articles approuvés" : "article approuvé";
  const pronom = nombre > 1 ? "Ils partiront" : "Il partira";
  return `${nombre} ${accord}. ${pronom} en publication selon les contrôles habituels.`;
}

export function phraseRejet(nombre: number): string {
  if (nombre <= 0) return MESSAGE_AUCUN_ARTICLE;
  return `${nombre} ${nombre > 1 ? "articles rejetés" : "article rejeté"}.`;
}

export async function approuverEnMasseDepuisSaisie(
  valeur: unknown,
  approuver: (score: number) => Promise<{ approved: number; ecartesFaitDementi?: number }>,
): Promise<ResultatGroupe> {
  const lu = lireScoreSaisi(valeur);
  if (!lu.ok) return lu;
  const { approved, ecartesFaitDementi = 0 } = await approuver(lu.score);
  const ecartes =
    ecartesFaitDementi > 0
      ? ` Écartés car la vérification dément un fait : ${ecartesFaitDementi}. Corrigez d'abord leur texte.`
      : "";
  return { ok: true, message: `${phraseApprobation(approved)}${ecartes}` };
}

export async function rejeterEnMasseDepuisSaisie(
  valeur: unknown,
  rejeter: (score: number) => Promise<{ rejected: number }>,
): Promise<ResultatGroupe> {
  const lu = lireScoreSaisi(valeur);
  if (!lu.ok) return lu;
  const { rejected } = await rejeter(lu.score);
  return { ok: true, message: phraseRejet(rejected) };
}
