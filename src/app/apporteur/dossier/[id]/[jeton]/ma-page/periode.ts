// Période d'une étape du parcours : composition et lecture de la chaîne envoyée au serveur.
// Le serveur ne connaît qu'un texte (1 à 30 caractères, sans « < » ni « > »). Ce module ne change RIEN à cette
// règle : il fabrique seulement, depuis des listes, un texte du même style que l'exemple existant
// (« 2009 – 2024 ») et que « depuis ». Aucun import : le paquet client de la route compte.

/** Mois abrégés dès que le nom complet dépasse 5 lettres : la plus longue période composée tient dans 30 signes. */
export const MOIS = [
  "janv.",
  "févr.",
  "mars",
  "avril",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
] as const;

export const NOMS_MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
] as const;

export interface PeriodeSaisie {
  /** 1 à 12, ou 0 / absent : pas de mois. */
  debutMois: number;
  debutAnnee: number;
  finMois: number;
  finAnnee: number;
  enCours: boolean;
}

const date = (mois: number, annee: number) =>
  (mois >= 1 && mois <= 12 ? `${MOIS[mois - 1]} ` : "") + annee;

/** Vrai quand la fin précède strictement le début (mois pris en compte seulement si les deux sont donnés). */
export function finAvantDebut(p: PeriodeSaisie): boolean {
  if (p.enCours || !p.debutAnnee || !p.finAnnee) return false;
  if (p.finAnnee !== p.debutAnnee) return p.finAnnee < p.debutAnnee;
  return p.debutMois > 0 && p.finMois > 0 && p.finMois < p.debutMois;
}

/**
 * La chaîne envoyée. Vide tant que l'année de début manque ou que la fin précède le début (le navigateur le dit,
 * et le serveur redemandera la période). « depuis … » quand la période est en cours ; sinon « début – fin » ;
 * une seule date si la fin est laissée vide.
 */
export function composerPeriode(p: PeriodeSaisie): string {
  if (!p.debutAnnee || finAvantDebut(p)) return "";
  const debut = date(p.debutMois, p.debutAnnee);
  if (p.enCours) return `depuis ${debut}`;
  if (!p.finAnnee) return debut;
  return `${debut} – ${date(p.finMois, p.finAnnee)}`;
}

const MOT_MOIS = MOIS.map((m) => m.replace(".", "\\.")).join("|");
const DATE = `(?:(${MOT_MOIS}) )?(\\d{4})`;
const RE_DEPUIS = new RegExp(`^depuis ${DATE}$`, "i");
const RE_PLAGE = new RegExp(`^${DATE}\\s*[–—-]\\s*${DATE}$`, "i");
const RE_SEULE = new RegExp(`^${DATE}$`, "i");

const rangMois = (m: string | undefined) =>
  m ? MOIS.findIndex((x) => x.toLowerCase() === m.toLowerCase()) + 1 : 0;

/**
 * Relit une période déjà enregistrée. `null` quand elle n'a pas été composée par les listes (texte libre d'un
 * ancien brouillon) : l'écran la garde alors telle quelle dans un champ texte de secours.
 */
export function lirePeriode(texte: string): PeriodeSaisie | null {
  const t = texte.trim();
  let m = RE_DEPUIS.exec(t);
  if (m)
    return {
      debutMois: rangMois(m[1]),
      debutAnnee: Number(m[2]),
      finMois: 0,
      finAnnee: 0,
      enCours: true,
    };
  m = RE_PLAGE.exec(t);
  if (m)
    return {
      debutMois: rangMois(m[1]),
      debutAnnee: Number(m[2]),
      finMois: rangMois(m[3]),
      finAnnee: Number(m[4]),
      enCours: false,
    };
  m = RE_SEULE.exec(t);
  if (m)
    return {
      debutMois: rangMois(m[1]),
      debutAnnee: Number(m[2]),
      finMois: 0,
      finAnnee: 0,
      enCours: false,
    };
  return null;
}
