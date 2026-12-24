/**
 * H12 · Lecture de l'export « Statistiques d'exploration » de la Search Console. Module PUR.
 *
 * L'API Search Console n'expose pas ces statistiques : le fichier CSV (Paramètres → Statistiques
 * d'exploration → Exporter) est déposé à la main sur le serveur du worker. Aucun appel réseau.
 * La reconnaissance des colonnes est tolérante (casse, accents, FR/EN) ; un fichier dont on ne
 * trouve pas la date et le nombre de demandes est REFUSÉ, jamais deviné.
 *
 * Ne contient que des dates et des nombres : aucune URL, aucune IP.
 */
import { parseCsvRows } from "../adaptateur/axion-server-qualiopi-presence-csv-utils";

/** Baisse des demandes d'exploration (7 j contre les 7 précédents) qui déclenche l'alerte. */
export const SEUIL_BAISSE_EXPLORATION = 0.3;
/** Sous ce volume sur la semaine précédente, une « baisse » n'est que du bruit. */
export const PLANCHER_DEMANDES = 100;
/** Jours requis (sur 7) dans chaque semaine pour comparer. */
export const JOURS_MIN_PAR_SEMAINE = 6;
/** Jours gardés dans l'instantané stocké. */
export const JOURS_GARDES = 90;

export interface JourExploration {
  /** `AAAA-MM-JJ`. */
  readonly date: string;
  readonly demandes: number;
  readonly octets: number | null;
  readonly tempsMs: number | null;
}

export interface LectureStats {
  readonly jours: readonly JourExploration[];
  readonly refus: string | null;
}

function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const COL_DATE = ["date", "jour", "day"];
const COL_DEMANDES = [
  "total crawl requests",
  "crawl requests",
  "nombre total de demandes d exploration",
  "total des demandes d exploration",
  "demandes d exploration",
];
const COL_OCTETS = [
  "total download size bytes",
  "total download size",
  "taille totale du telechargement octets",
  "taille totale du telechargement",
];
const COL_TEMPS = [
  "average response time ms",
  "average response time",
  "temps de reponse moyen ms",
  "temps de reponse moyen",
];

function trouver(entetes: readonly string[], candidats: readonly string[]): number {
  for (const c of candidats) {
    const i = entetes.findIndex((e) => e === c);
    if (i >= 0) return i;
  }
  return entetes.findIndex((e) => candidats.some((c) => e.startsWith(c)));
}

function nombre(brut: string | undefined): number | null {
  if (brut === undefined) return null;
  const t = brut.replace(/[\s  ]/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function dateIso(brut: string | undefined): string | null {
  const t = (brut ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  return fr ? `${fr[3]}-${fr[2]}-${fr[1]}` : null;
}

export function lireCsvStatsExploration(texte: string): LectureStats {
  const { headers, rows } = parseCsvRows(texte);
  if (headers.length === 0 || rows.length === 0) return { jours: [], refus: "fichier_vide" };
  const entetes = headers.map(norm);
  const iDate = trouver(entetes, COL_DATE);
  const iDem = trouver(entetes, COL_DEMANDES);
  if (iDate < 0 || iDem < 0) return { jours: [], refus: "colonnes_inconnues" };
  const iOct = trouver(entetes, COL_OCTETS);
  const iTemps = trouver(entetes, COL_TEMPS);
  const vus = new Map<string, JourExploration>();
  for (const l of rows) {
    const date = dateIso(l[iDate]);
    const demandes = nombre(l[iDem]);
    if (!date || demandes === null) continue;
    vus.set(date, {
      date,
      demandes,
      octets: iOct >= 0 ? nombre(l[iOct]) : null,
      tempsMs: iTemps >= 0 ? nombre(l[iTemps]) : null,
    });
  }
  const jours = [...vus.values()].sort((a, b) => a.date.localeCompare(b.date));
  return { jours, refus: jours.length === 0 ? "aucune_ligne_valide" : null };
}

export interface SemaineExploration {
  readonly jours: number;
  readonly demandes: number;
}

export interface ComparaisonExploration {
  readonly courante: SemaineExploration;
  readonly precedente: SemaineExploration;
  /** Proportion de baisse (0,35 = −35 %) ; négative si hausse ; `null` si non comparable. */
  readonly baisse: number | null;
}

function ajouterJours(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 7 derniers jours du fichier (jusqu'à sa dernière date) contre les 7 précédents. */
export function comparerSemaines(jours: readonly JourExploration[]): ComparaisonExploration | null {
  const fin = jours[jours.length - 1]?.date;
  if (!fin) return null;
  const debutCour = ajouterJours(fin, -6);
  const debutPrec = ajouterJours(fin, -13);
  const somme = (de: string, a: string): SemaineExploration => {
    const sel = jours.filter((j) => j.date >= de && j.date <= a);
    return { jours: sel.length, demandes: sel.reduce((s, j) => s + j.demandes, 0) };
  };
  const courante = somme(debutCour, fin);
  const precedente = somme(debutPrec, ajouterJours(debutCour, -1));
  const comparable =
    courante.jours >= JOURS_MIN_PAR_SEMAINE &&
    precedente.jours >= JOURS_MIN_PAR_SEMAINE &&
    precedente.demandes >= PLANCHER_DEMANDES;
  return {
    courante,
    precedente,
    baisse: comparable ? (precedente.demandes - courante.demandes) / precedente.demandes : null,
  };
}
