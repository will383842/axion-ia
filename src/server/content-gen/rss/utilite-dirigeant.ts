/**
 * Score d'utilité d'une actualité pour un dirigeant de TPE/PME (R1, 2026-12-19).
 *
 * Fonction PURE et GRATUITE : aucun appel réseau, aucun appel IA. Elle lit le titre et le résumé
 * d'un article de flux (anglais ou français) et rend un entier. Les points s'ajoutent par
 * critère (un critère compte une seule fois, quel que soit le nombre de mots trouvés), les
 * critères « bruit » retirent des points (finance, recherche, puces, rumeurs, et le vocabulaire
 * réservé aux développeurs : SDK, API, Bedrock, Docker…).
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
export const ACTUALITES_MAX_PAR_SEMAINE_DEFAUT = 5;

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
    // Termes réglementaires PRÉCIS : suffisent seuls.
    nom: "obligation-legale",
    points: 3,
    motif:
      /\b(reglementation|rgpd|conformite|ai act|facture electronique|facturation electronique|urssaf|dsn|gdpr|legal requirement|fines? (of|for))\b/,
  },
  {
    // Mots réglementaires GÉNÉRIQUES : ne comptent qu'avec un lien à l'entreprise ou à
    // l'usage de l'IA en Europe (voir LIEN_ENTREPRISE / LIEN_IA_EUROPE).
    nom: "obligation-generique",
    points: 3,
    motif:
      /\b(obligations?|obligatoires?|reglement|decrets?|directive|amendes?|sanctions?|echeance|mandatory|compliance|regulations?|deadline)\b|\b(loi|lois)\b/,
  },
  {
    nom: "cybersecurite",
    points: 2,
    motif:
      /\b(cybersecurite|cybersecurity|cyber-?attaques?|arnaques?|phishing|hameconnage|ransomwares?|rancongiciels?|scams?|fraudes?|data breach(es)?|data leaks?|fuites? de donnees|deepfakes?)\b/,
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
      /\b(bourse|boursier|cac ?40|nasdaq|wall street|stock market|stock exchange|stock prices?|(ai|tech|chip|software|growth) stocks|stocks? (fall|falls|drop|drops|surge|surges|rally|rallies|slide|slides|tumble|tumbles|jump|jumps|plunge|plunges)|shares|actions? en bourse|earnings|resultats trimestriels|market cap|capitalisation boursiere)\b/,
  },
  {
    // Sources écrites pour des développeurs (F144) : un patron de TPE/PME n'en tire rien.
    nom: "reserve-developpeurs",
    points: -3,
    motif:
      /\b(sdks?|apis?|endpoints?|inference profiles?|profils? d'inference|model cards?|fine-?tun\w*|open-?weights?|weights|latency|latence|tokens? (par|per) seconde?|context window|cli|kubernetes|docker|terraform|github|pull requests?|repository|devops|mlops|vertex ai|bedrock|sagemaker|azure ai foundry|hugging ?face|llama\.cpp|quantiz\w*|rag|vector databases?|embeddings?|python|typescript|javascript)\b/,
  },
  {
    nom: "rumeur",
    points: -3,
    motif:
      /\b(rumeurs?|rumou?rs?|leaked|reportedly|speculation|speculations|selon des sources|insiders?)\b/,
  },
];

/** Lien à l'entreprise : métier, dirigeant, employeur… */
const LIEN_ENTREPRISE =
  /\b(entreprises?|employeurs?|dirigeants?|businesses|business|employers?|companies|salaries?|comptabilite|comptables?|devis|facturation|factures?|paie|recrutement|artisans?|commercants?|btp|avocats?|restaurateurs?|immobilier|tpe|pme|accounting|bookkeeping|invoic\w+|payroll|hiring|smbs?|smes?|retailers?)\b/;

/** Lien à l'usage de l'IA en Europe. */
function lienIaEurope(texte: string): boolean {
  return (
    /\b(ia|ai|intelligence artificielle)\b/.test(texte) &&
    /\b(europe|europeen\w*|ue|eu|france|francais\w*)\b/.test(texte)
  );
}

const OUTILS_BUREAU = new RegExp(CRITERES.find((c) => c.nom === "outil-bureau")!.motif.source, "g");

/** Score d'utilité d'un article (titre + résumé). Peut être négatif. */
export function scoreUtiliteDirigeant(
  titre: string | null | undefined,
  resume?: string | null,
): number {
  const texte = normaliser(`${titre ?? ""} ${resume ?? ""}`);
  if (texte.trim() === "") return 0;
  let score = 0;
  for (const c of CRITERES) {
    if (!c.motif.test(texte)) continue;
    if (c.nom === "obligation-generique" && !(LIEN_ENTREPRISE.test(texte) || lienIaEurope(texte))) {
      continue;
    }
    score += c.points;
  }
  // Deux outils de bureau distincts (ex. ChatGPT dans Excel) : +1.
  const outils = new Set(texte.match(OUTILS_BUREAU) ?? []);
  if (outils.size >= 2) score += 1;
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

/** Ligne lue pour le comptage du quota d'actualités (7 jours, bornée). */
export interface LigneActualiteCompte {
  readonly createdAt: Date;
  readonly inputPayload: unknown;
}

/**
 * Compte du jour et des 7 jours : TOUTES les actualités `blog_from_rss` (relevé automatique,
 * lancement manuel, campagne), sauf les régénérations d'un article (`refreshArticleId` présent :
 * même article, pas une actualité de plus). Filtre en JS : une clé JSON absente ou un `inputPayload`
 * NULL ne doit jamais exclure la ligne (le filtre JSON de Prisma l'écarterait).
 */
export function compterActualites(
  lignes: ReadonlyArray<LigneActualiteCompte>,
  debutJour: Date,
): { readonly jour: number; readonly semaine: number } {
  let jour = 0;
  let semaine = 0;
  for (const l of lignes) {
    const p = l.inputPayload;
    const refresh =
      typeof p === "object" && p !== null && !Array.isArray(p)
        ? (p as Record<string, unknown>)["refreshArticleId"]
        : undefined;
    if (typeof refresh === "string" && refresh.length > 0) continue;
    semaine += 1;
    if (l.createdAt.getTime() >= debutJour.getTime()) jour += 1;
  }
  return { jour, semaine };
}
