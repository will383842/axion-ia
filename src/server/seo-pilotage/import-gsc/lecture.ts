/**
 * Import des exports « Pages » de la Search Console (V2-5) : lecture PURE. Aucun réseau, aucune base.
 *
 * Will dépose le bouton « Exporter » de l'onglet Pages : soit l'APERÇU (graphique quotidien
 * indexées / non indexées + tableau des raisons), soit un MOTIF (tableau ≤ 1 000 adresses + graphique
 * quotidien du motif + métadonnées qui nomment le motif). Le type est reconnu par les EN-TÊTES (français
 * et anglais), jamais par le nom de fichier seul ; un fichier inconnu est REFUSÉ, jamais deviné.
 *
 * ⚠️ Noms de fichiers et d'en-têtes À ALIGNER sur un export réel (fixture à fournir par Will, comme
 * `liens/csv-gsc.ts`) : les fixtures des tests sont fabriquées d'après la documentation.
 */
import { parseCsvRows } from "../adaptateur/axion-server-qualiopi-presence-csv-utils";
import { codeMotif } from "../motifs/codes";
import { lireAmeliorations } from "./ameliorations";

export const OCTETS_MAX = 2_000_000;
export const ADRESSES_MAX = 1_000;
export const POINTS_MAX = 120;
export const RAISONS_MAX = 100;
const CELLULE_MAX = 500;

export type TypeImportGsc = "gsc_pages_apercu" | "gsc_pages_motif" | "gsc_enrichi";

export interface FichierCsv {
  readonly nom: string;
  readonly texte: string;
}
export interface PointSerie {
  /** `YYYY-MM-DD`. */
  readonly date: string;
  readonly nombre: number;
  /** Aperçu : `indexe` ou `non_indexe`. Motif : absent (le code du motif est dans la lecture). */
  readonly cle?: "indexe" | "non_indexe" | "valide" | "invalide" | "avertissement";
}
export interface LectureExport {
  readonly type: TypeImportGsc;
  /** Code canonique du motif (type « motif » seulement). */
  readonly motif?: string;
  readonly serie: ReadonlyArray<PointSerie>;
  readonly adresses: ReadonlyArray<{ adresse: string; derniereExploration?: string }>;
  /** Aperçu : le tableau des raisons (motif en code canonique). */
  readonly raisons?: ReadonlyArray<{ motif: string; pages: number }>;
  /** N12 : code de l'amélioration (`fil_ariane`, `offre_emploi`…). */
  readonly enrichi?: string;
  /** N12 : tableau des problèmes (texte de Google + nombre d'éléments). */
  readonly problemes?: ReadonlyArray<{ probleme: string; elements: number }>;
}
export interface Refus {
  readonly refus: string;
}
export type ResultatLecture = LectureExport | Refus;

export const estRefus = (r: ResultatLecture): r is Refus => "refus" in r;

function norm(h: string): string {
  return h
    .replace(/^﻿/, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const ENTETES_DATE = ["date", "jour"];
const ENTETES_ADRESSE = ["url", "adresse", "adresse url", "page"];
const ENTETES_RAISON = ["reason", "raison", "motif", "why pages aren t indexed", "pourquoi"];
const ENTETES_PAGES = ["pages", "page count", "nombre de pages", "nombre", "count"];
const ENTETES_EXPLORATION = [
  "last crawled",
  "derniere exploration",
  "last crawl",
  "derniere analyse",
];
const ENTETES_PROPRIETE = ["property", "propriete", "parametre", "name", "nom"];
const ENTETES_VALEUR = ["value", "valeur"];
const PROPRIETES_MOTIF = [
  "issue",
  "probleme",
  "reason",
  "raison",
  "motif",
  "status",
  "statut",
  "page indexing status",
  "type",
];
const COLONNES_INDEXEES = ["indexed", "indexee", "indexees", "pages indexees", "indexed pages"];
const COLONNES_NON_INDEXEES = [
  "not indexed",
  "non indexee",
  "non indexees",
  "pages non indexees",
  "not indexed pages",
];

const trouver = (entetes: ReadonlyArray<string>, candidats: ReadonlyArray<string>): number =>
  entetes.findIndex((h) => candidats.includes(h));

function jourIso(brut: string): string | null {
  const t = brut.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2})?)?/.exec(t);
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  const [a, m, j] = iso ? [iso[1], iso[2], iso[3]] : fr ? [fr[3], fr[2], fr[1]] : [];
  if (!a || !m || !j) return null;
  const s = `${a}-${m}-${j}`;
  const ms = Date.parse(`${s}T00:00:00Z`);
  return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== s ? null : s;
}

function entier(brut: string): number | null {
  const n = Number(brut.replace(/[\s  ,]/g, ""));
  return Number.isInteger(n) && n >= 0 && n < 1e9 ? n : null;
}

interface Tableau {
  readonly nom: string;
  readonly entetes: ReadonlyArray<string>;
  readonly lignes: ReadonlyArray<ReadonlyArray<string>>;
}

function lireTableau(f: FichierCsv): Tableau | null {
  const { headers, rows } = parseCsvRows(f.texte);
  if (headers.length === 0) return null;
  return { nom: f.nom, entetes: headers.map(norm), lignes: rows };
}

/** Lit un export (un ou plusieurs CSV). Refuse tout ce qui n'est pas reconnu. */
export function lireExport(fichiers: ReadonlyArray<FichierCsv>): ResultatLecture {
  if (fichiers.length === 0) return { refus: "Aucun fichier CSV dans le dépôt." };
  if (fichiers.reduce((s, f) => s + f.texte.length, 0) > OCTETS_MAX) {
    return { refus: "Fichiers trop gros (2 Mo au plus)." };
  }
  // N12 : un export « Améliorations » se reconnaît à sa métadonnée « Amélioration ».
  const enrichi = lireAmeliorations(fichiers);
  if (enrichi) return enrichi;
  const tableaux = fichiers.map(lireTableau).filter((t): t is Tableau => t !== null);

  const graphique = tableaux.find(
    (t) => trouver(t.entetes, ENTETES_DATE) === 0 && t.entetes.length >= 2,
  );
  const adresses = tableaux.find(
    (t) => trouver(t.entetes, ENTETES_ADRESSE) >= 0 && trouver(t.entetes, ENTETES_DATE) < 0,
  );
  const raisons = tableaux.find(
    (t) => trouver(t.entetes, ENTETES_RAISON) >= 0 && trouver(t.entetes, ENTETES_PAGES) >= 0,
  );
  const meta = tableaux.find(
    (t) => trouver(t.entetes, ENTETES_PROPRIETE) >= 0 && trouver(t.entetes, ENTETES_VALEUR) >= 0,
  );

  // 1. Série quotidienne (graphique), commune aux deux types.
  const serie: PointSerie[] = [];
  let aperçuDeuxColonnes = false;
  if (graphique) {
    const iIdx = trouver(graphique.entetes, COLONNES_INDEXEES);
    const iNon = trouver(graphique.entetes, COLONNES_NON_INDEXEES);
    aperçuDeuxColonnes = iIdx >= 0 && iNon >= 0;
    // Jamais deviné : sans colonne de compte reconnue par son EN-TÊTE, le graphique est refusé
    // (la colonne 2 ne vaut pas « les pages » parce qu'elle est la seconde).
    const colUnique = aperçuDeuxColonnes ? -1 : trouver(graphique.entetes, ENTETES_PAGES);
    if (!aperçuDeuxColonnes && colUnique < 0) {
      return {
        refus: `Graphique « ${graphique.nom} » : aucune colonne de nombre de pages reconnue par son en-tête (rien n'est deviné).`,
      };
    }
    for (const l of graphique.lignes) {
      const date = jourIso(l[0] ?? "");
      if (!date) return { refus: `Graphique « ${graphique.nom} » : date illisible.` };
      if (aperçuDeuxColonnes) {
        const a = entier(l[iIdx] ?? "");
        const b = entier(l[iNon] ?? "");
        if (a === null || b === null)
          return { refus: `Graphique « ${graphique.nom} » : nombre illisible.` };
        serie.push({ date, nombre: a, cle: "indexe" }, { date, nombre: b, cle: "non_indexe" });
      } else {
        const n = entier(l[colUnique] ?? "");
        if (n === null) return { refus: `Graphique « ${graphique.nom} » : nombre illisible.` };
        serie.push({ date, nombre: n });
      }
    }
    const jours = new Set(serie.map((p) => p.date)).size;
    if (jours > POINTS_MAX) return { refus: `Graphique de plus de ${POINTS_MAX} jours : refusé.` };
  }

  // 2. Type APERÇU : tableau des raisons + (idéalement) graphique à deux colonnes.
  if (raisons && !adresses) {
    if (graphique && !aperçuDeuxColonnes) {
      return {
        refus: `Graphique « ${graphique.nom} » : un aperçu demande les colonnes « indexées » et « non indexées » (une seule colonne ne dit pas laquelle).`,
      };
    }
    const iR = trouver(raisons.entetes, ENTETES_RAISON);
    const iP = trouver(raisons.entetes, ENTETES_PAGES);
    if (raisons.lignes.length > RAISONS_MAX) return { refus: "Trop de raisons dans le tableau." };
    const lues: Array<{ motif: string; pages: number }> = [];
    for (const l of raisons.lignes) {
      const texte = (l[iR] ?? "").trim().slice(0, CELLULE_MAX);
      const pages = entier(l[iP] ?? "");
      if (!texte || pages === null)
        return { refus: `Tableau « ${raisons.nom} » : ligne illisible.` };
      lues.push({ motif: codeMotif(texte), pages });
    }
    if (lues.length === 0 && serie.length === 0) return { refus: "Export vide." };
    return { type: "gsc_pages_apercu", serie, adresses: [], raisons: lues };
  }

  // 3. Type MOTIF : tableau d'adresses + métadonnées qui nomment le motif.
  if (adresses) {
    if (adresses.lignes.length > ADRESSES_MAX) {
      return { refus: `Plus de ${ADRESSES_MAX} adresses : refusé (limite de la Search Console).` };
    }
    const iA = trouver(adresses.entetes, ENTETES_ADRESSE);
    const iE = trouver(adresses.entetes, ENTETES_EXPLORATION);
    const lues = adresses.lignes
      .map((l) => ({
        adresse: (l[iA] ?? "").trim().slice(0, CELLULE_MAX),
        ...(iE >= 0 && l[iE]
          ? { derniereExploration: (jourIso(l[iE]!) ?? undefined) as string }
          : {}),
      }))
      .filter((a) => a.adresse !== "");
    let motifBrut: string | null = null;
    if (meta) {
      const iPr = trouver(meta.entetes, ENTETES_PROPRIETE);
      const iV = trouver(meta.entetes, ENTETES_VALEUR);
      for (const l of meta.lignes) {
        if (PROPRIETES_MOTIF.includes(norm(l[iPr] ?? "")) && (l[iV] ?? "").trim()) {
          motifBrut = (l[iV] ?? "").trim();
          break;
        }
      }
    }
    if (!motifBrut)
      return { refus: "Le motif d'exclusion n'est nommé dans aucune métadonnée : refusé." };
    return {
      type: "gsc_pages_motif",
      motif: codeMotif(motifBrut),
      serie,
      adresses: lues.map((a) => ({
        adresse: a.adresse,
        ...(a.derniereExploration ? { derniereExploration: a.derniereExploration } : {}),
      })),
    };
  }

  return {
    refus: "Fichier non reconnu : ni aperçu des pages, ni motif d'exclusion (rien n'est deviné).",
  };
}
