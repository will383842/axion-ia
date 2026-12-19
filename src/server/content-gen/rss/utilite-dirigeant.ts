/**
 * Score d'utilité d'une actualité pour un dirigeant de TPE/PME (R1, 2026-12-19).
 *
 * Fonction PURE et GRATUITE : aucun appel réseau, aucun appel IA. Elle lit le titre et le résumé
 * d'un article de flux (anglais ou français) et rend un entier. Les points s'ajoutent par
 * critère (un critère compte une seule fois, quel que soit le nombre de mots trouvés), les
 * critères « bruit » retirent des points.
 *
 * Le seuil sert à écarter ce qui n'intéresse pas un dirigeant : sous le seuil, l'article est
 * marqué vu et aucune génération n'est lancée. Le tri retient d'abord le score, puis la date.
 */

/** Score minimal pour qu'une actualité puisse être générée. */
export const SEUIL_UTILITE_DIRIGEANT = 3;

/** Une actualité au plus par jour, quel que soit le réglage « par jour ». */
export const ACTUALITES_MAX_PAR_JOUR = 1;

/** Fenêtre glissante du plafond hebdomadaire (jours). */
export const FENETRE_SEMAINE_JOURS = 7;

/** Réglage hebdomadaire par défaut (`policies.rssMaxPerWeek` absent). */
export const ACTUALITES_MAX_PAR_SEMAINE_DEFAUT = 2;

interface Critere {
  readonly nom: string;
  readonly points: number;
  readonly motif: RegExp;
}

/** Minuscules, sans accents, apostrophes typographiques ramenées à « ' ». */
function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2019\u2018]/g, "'")
    .toLowerCase();
}

const CRITERES: ReadonlyArray<Critere> = [
  {
    nom: "cout",
    points: 2,
    motif:
      /\b(prix|tarifs?|couts?|gratuit(e|es|s)?|economies|economiser|abonnements?|pricing|price|prices|costs?|cheaper|free (plan|tier)|subscriptions?|savings?)\b/,
  },
  {
    nom: "temps-gagne",
    points: 2,
    motif:
      /\b(gagner du temps|gain de temps|automatis\w+|productivite|save time|saves time|time-saving|automat\w+|productivity|workflows?)\b/,
  },
  {
    nom: "obligation-legale",
    points: 3,
    motif:
      /\b(obligations?|obligatoires?|reglementation|reglement|decrets?|directive|rgpd|conformite|ai act|facture electronique|facturation electronique|urssaf|dsn|amendes?|sanctions?|echeance|mandatory|compliance|regulations?|gdpr|deadline|legal requirement|fines? (of|for))\b|\b(loi|lois)\b/,
  },
  {
    nom: "outil-bureau",
    points: 2,
    motif:
      /\b(excel|microsoft word|ms word|outlook|microsoft teams|microsoft 365|office 365|copilot|google workspace|gmail|google sheets|google docs|chatgpt|slack|zoom|whatsapp|notion ai|pdf|sharepoint|onedrive)\b/,
  },
  {
    nom: "aide-publique",
    points: 3,
    motif:
      /\b(subventions?|aides? publiques?|aides? de l'etat|aide d'etat|france num|bpifrance|credit d'impot|prets? d'honneur|grants?|subsid(y|ies)|tax credits?|government support)\b/,
  },
  {
    nom: "metier",
    points: 2,
    motif:
      /\b(comptabilite|comptables?|devis|facturation|factures?|paie|recrutement|artisans?|commercants?|btp|avocats?|restaurateurs?|immobilier|tpe|pme|accounting|bookkeeping|invoic\w+|payroll|hiring|small business(es)?|smbs?|smes?|retailers?)\b/,
  },
  {
    nom: "levee-de-fonds",
    points: -4,
    motif:
      /\b(levee de fonds|leve \d|leve des|raises? \$|raises? \d|raised|funding round|series [a-e]|seed round|valorisation|valuation|licorne|unicorn|ipo|introduction en bourse)\b/,
  },
  {
    nom: "recherche-academique",
    points: -3,
    motif:
      /\b(arxiv|preprint|neurips|icml|iclr|researchers?|chercheurs?|universite|university|academic|etude scientifique|peer-reviewed|benchmarks?)\b/,
  },
  {
    nom: "puces",
    points: -3,
    motif:
      /\b(puces?|semi-?conducteurs?|semiconductors?|chips?|gpus?|nvidia|tsmc|amd|data ?centers?|centres? de donnees)\b/,
  },
  {
    nom: "bourse",
    points: -3,
    motif:
      /\b(bourse|boursier|cac ?40|nasdaq|wall street|stocks?|shares|actions? en bourse|earnings|resultats trimestriels|market cap|capitalisation boursiere)\b/,
  },
  {
    nom: "rumeur",
    points: -3,
    motif:
      /\b(rumeurs?|rumou?rs?|leaks?|leaked|reportedly|speculation|speculations|selon des sources|insiders?)\b/,
  },
];

/** Score d'utilité d'un article (titre + résumé). Peut être négatif. */
export function scoreUtiliteDirigeant(
  titre: string | null | undefined,
  resume?: string | null,
): number {
  const texte = normaliser(`${titre ?? ""} ${resume ?? ""}`);
  if (texte.trim() === "") return 0;
  let score = 0;
  for (const c of CRITERES) {
    if (c.motif.test(texte)) score += c.points;
  }
  return score;
}

export function estUtileDirigeant(score: number): boolean {
  return score >= SEUIL_UTILITE_DIRIGEANT;
}

/** Tri : score décroissant, puis date décroissante (sans date = en dernier). */
export function comparerParUtilite(
  a: { readonly score: number; readonly ts: number | null },
  b: { readonly score: number; readonly ts: number | null },
): number {
  if (b.score !== a.score) return b.score - a.score;
  return (b.ts ?? 0) - (a.ts ?? 0);
}

/**
 * Budget du passage : le plus petit du reste du jour et du reste sur 7 jours glissants.
 * `maxParJour` = plafond déjà calculé (0 = pause). `maxParSemaine` 0 = pause.
 * Jamais plus de `ACTUALITES_MAX_PAR_JOUR` par jour.
 */
export function budgetPassage(input: {
  readonly maxParJour: number;
  readonly maxParSemaine: number;
  readonly dejaAujourdhui: number;
  readonly dejaSurSeptJours: number;
}): number {
  if (input.maxParJour <= 0 || input.maxParSemaine <= 0) return 0;
  const resteJour = Math.min(input.maxParJour, ACTUALITES_MAX_PAR_JOUR) - input.dejaAujourdhui;
  const resteSemaine = input.maxParSemaine - input.dejaSurSeptJours;
  return Math.max(0, Math.min(resteJour, resteSemaine));
}
