/**
 * Semaine d'analyse (C15, conception § 7.3). Module PUR.
 *
 * La semaine est celle du LUNDI, en date UTC seule : `ContenuProposition.semaine` est une colonne
 * `date`, et deux passages du même lundi doivent viser la même ligne.
 */

const JOUR_MS = 86_400_000;

/** Date UTC à minuit (heure de Paris ignorée : la colonne Prisma est une date). */
export const jourUtc = (d: Date): Date =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** Lundi de la semaine contenant `d` (dimanche → lundi précédent). */
export function lundiDe(d: Date): Date {
  const jour = jourUtc(d);
  const jourSemaine = jour.getUTCDay(); // 0 = dimanche, 1 = lundi
  const recul = jourSemaine === 0 ? 6 : jourSemaine - 1;
  return new Date(jour.getTime() - recul * JOUR_MS);
}

/** Dimanche suivant exclu. */
export const finSemaine = (lundi: Date): Date => new Date(lundi.getTime() + 7 * JOUR_MS);

/** Clé stable de la semaine : `AAAA-MM-JJ` du lundi. */
export const cleSemaine = (lundi: Date): string => lundi.toISOString().slice(0, 10);
