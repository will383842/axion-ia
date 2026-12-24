/**
 * Import des exports « Améliorations » de la Search Console (N12) : lecture PURE.
 *
 * Un export = graphique quotidien (valides / avertissements / non valides) + tableau des problèmes +
 * métadonnées qui NOMMENT l'amélioration. Le type vient des métadonnées, jamais du nom de fichier ;
 * un type inconnu est REFUSÉ, jamais deviné. Écriture : `SeoMotifJour`, `source = "csv"`,
 * `motif = "enrichi:<type>:<valide|invalide|avertissement>"` (aucune table nouvelle).
 *
 * ⚠️ En-têtes à ALIGNER sur un export réel (fixture à fournir par Will).
 */
import { parseCsvRows } from "../adaptateur/axion-server-qualiopi-presence-csv-utils";
import type { FichierCsv, LectureExport, PointSerie, Refus } from "./lecture";

export const POINTS_MAX_ENRICHI = 120;
export const PROBLEMES_MAX = 100;
/**
 * Les lignes d'amélioration vivent dans `SeoMotifJour` à côté des motifs d'exclusion : tout lecteur
 * de MOTIFS les écarte avec `NOT: LIGNES_ENRICHIES`.
 */
export const LIGNES_ENRICHIES = { motif: { startsWith: "enrichi:" } };

/** code stable → libellés reconnus (normalisés). */
export const TYPES_ENRICHIS: Readonly<Record<string, ReadonlyArray<string>>> = {
  fil_ariane: ["fils d ariane", "fil d ariane", "breadcrumbs", "breadcrumb"],
  offre_emploi: ["offres d emploi", "offre d emploi", "job postings", "job posting"],
  faq: ["faq", "questions frequentes"],
  article: ["articles", "article"],
};
export const LIBELLES_ENRICHIS: Readonly<Record<string, string>> = {
  fil_ariane: "Fils d'Ariane",
  offre_emploi: "Offres d'emploi",
  faq: "Questions fréquentes",
  article: "Articles",
};

const norm = (h: string): string =>
  h
    .replace(/^﻿/, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const PROPRIETES = ["amelioration", "enhancement", "type d amelioration", "enhancement type"];
const COL_VALIDE = ["valides", "valide", "valid", "valid items", "elements valides"];
const COL_INVALIDE = [
  "non valides",
  "non valide",
  "invalid",
  "invalid items",
  "elements non valides",
];
const COL_AVERT = [
  "valides avec avertissements",
  "valide avec avertissements",
  "valid with warnings",
  "avertissements",
  "warnings",
];
const COL_PROBLEME = ["probleme", "problemes", "issue", "issues"];
const COL_ELEMENTS = ["elements", "items", "pages", "nombre"];

const idx = (e: ReadonlyArray<string>, c: ReadonlyArray<string>): number =>
  e.findIndex((h) => c.includes(h));

function jourIso(brut: string): string | null {
  const t = brut.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  const [a, m, j] = iso ? [iso[1], iso[2], iso[3]] : fr ? [fr[3], fr[2], fr[1]] : [];
  if (!a || !m || !j) return null;
  const s = `${a}-${m}-${j}`;
  const ms = Date.parse(`${s}T00:00:00Z`);
  return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== s ? null : s;
}
const entier = (b: string): number | null => {
  const n = Number(b.replace(/[\s  ,]/g, ""));
  return Number.isInteger(n) && n >= 0 && n < 1e9 ? n : null;
};

/**
 * `null` = ce n'est pas un export « Améliorations » (le lecteur « Pages » prend la main).
 * Refus = c'en est un (métadonnée d'amélioration présente) mais illisible.
 */
export function lireAmeliorations(
  fichiers: ReadonlyArray<FichierCsv>,
): LectureExport | Refus | null {
  const tableaux = fichiers.flatMap((f) => {
    const { headers, rows } = parseCsvRows(f.texte);
    return headers.length === 0 ? [] : [{ nom: f.nom, entetes: headers.map(norm), lignes: rows }];
  });
  let brut: string | null = null;
  for (const t of tableaux) {
    const p = idx(t.entetes, ["propriete", "property", "parametre", "name", "nom"]);
    const v = idx(t.entetes, ["valeur", "value"]);
    if (p < 0 || v < 0) continue;
    for (const l of t.lignes) {
      if (PROPRIETES.includes(norm(l[p] ?? "")) && (l[v] ?? "").trim()) {
        brut = (l[v] ?? "").trim();
        break;
      }
    }
  }
  if (brut === null) return null;
  const n = norm(brut);
  const type = Object.keys(TYPES_ENRICHIS).find((k) => TYPES_ENRICHIS[k]!.includes(n));
  if (!type) return { refus: "Amélioration inconnue : refusée (rien n'est deviné)." };

  const graphique = tableaux.find((t) => t.entetes[0] === "date" || t.entetes[0] === "jour");
  if (!graphique) return { refus: "Graphique quotidien absent : refusé." };
  const iV = idx(graphique.entetes, COL_VALIDE);
  const iN = idx(graphique.entetes, COL_INVALIDE);
  const iA = idx(graphique.entetes, COL_AVERT);
  if (iV < 0 && iN < 0) {
    return { refus: "Graphique : aucune colonne « valides » ou « non valides » reconnue." };
  }
  if (graphique.lignes.length === 0) return { refus: "Export vide." };
  const cols: ReadonlyArray<[number, "valide" | "invalide" | "avertissement"]> = [
    [iV, "valide"],
    [iN, "invalide"],
    [iA, "avertissement"],
  ];
  const serie: PointSerie[] = [];
  for (const l of graphique.lignes) {
    const date = jourIso(l[0] ?? "");
    if (!date) return { refus: "Graphique : date illisible." };
    for (const [i, cle] of cols) {
      if (i < 0) continue;
      const nb = entier(l[i] ?? "");
      if (nb === null) return { refus: "Graphique : nombre illisible." };
      serie.push({ date, nombre: nb, cle });
    }
  }
  if (new Set(serie.map((p) => p.date)).size > POINTS_MAX_ENRICHI) {
    return { refus: `Graphique de plus de ${POINTS_MAX_ENRICHI} jours : refusé.` };
  }

  const problemes: Array<{ probleme: string; elements: number }> = [];
  const tab = tableaux.find(
    (t) => idx(t.entetes, COL_PROBLEME) >= 0 && idx(t.entetes, COL_ELEMENTS) >= 0,
  );
  if (tab) {
    if (tab.lignes.length > PROBLEMES_MAX) return { refus: "Trop de problèmes dans le tableau." };
    const ip = idx(tab.entetes, COL_PROBLEME);
    const ie = idx(tab.entetes, COL_ELEMENTS);
    for (const l of tab.lignes) {
      const probleme = (l[ip] ?? "").trim().slice(0, 200);
      const elements = entier(l[ie] ?? "");
      if (!probleme || elements === null)
        return { refus: "Tableau des problèmes : ligne illisible." };
      problemes.push({ probleme, elements });
    }
  }
  return { type: "gsc_enrichi", enrichi: type, serie, adresses: [], problemes };
}
