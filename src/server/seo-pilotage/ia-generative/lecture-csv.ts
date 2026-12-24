/**
 * G7 · Lecture des exports « IA générative » de Google (rapport Search Console, 06/2026, sans API) et
 * « AI Performance » de Bing Webmaster Tools (aperçu public, sans API). Module PUR : aucun réseau,
 * aucune base. Le fichier est déposé à la main ; le TYPE est déclaré par la personne qui dépose
 * (un export Google « Pages » ordinaire a les mêmes colonnes : on ne le devine pas).
 *
 * ⚠️ Les noms d'en-têtes viennent de la documentation, pas d'un export réel : reconnaissance
 * tolérante (casse, accents, apostrophes, français/anglais) et refus EXPLICITE si une colonne
 * indispensable manque. À aligner sur un export réel (fixture à fournir par Will).
 *
 * VIE PRIVÉE : les requêtes (texte libre, « grounding queries » de Bing, requêtes de Google) sont
 * ignorées dès la lecture et ne sont jamais stockées : seuls des nombres, des dates et des chemins
 * de pages publiques sortent d'ici.
 */
import { parseCsvRows } from "../adaptateur/axion-server-qualiopi-presence-csv-utils";
import { cheminSeul } from "../sources-site/referents";

export type SourceIa = "google" | "bing";

export const TAILLE_MAX_OCTETS = 2_000_000;
export const LIGNES_MAX = 50_000;
export const PAGES_GARDEES = 50;
export const ERREURS_MAX = 20;

export interface PointJour {
  readonly jour: string;
  readonly clics: number | null;
  readonly impressions: number | null;
  readonly citations: number | null;
}
export interface PageIa {
  readonly page: string;
  readonly clics: number | null;
  readonly impressions: number | null;
  readonly citations: number | null;
}
export interface ErreurLigneIa {
  readonly ligne: number;
  readonly raison: string;
}

export type ResultatLectureIa =
  | {
      readonly ok: true;
      readonly source: SourceIa;
      readonly nbLignes: number;
      readonly nbRefusees: number;
      readonly debut: string | null;
      readonly fin: string | null;
      readonly total: {
        readonly clics: number | null;
        readonly impressions: number | null;
        readonly citations: number | null;
      };
      /** Du plus ancien au plus récent ; vide si le fichier n'a pas de colonne de date. */
      readonly parJour: ReadonlyArray<PointJour>;
      /** Les pages en tête (au plus `PAGES_GARDEES`) ; vide si le fichier n'a pas de colonne de page. */
      readonly pages: ReadonlyArray<PageIa>;
      readonly erreurs: ReadonlyArray<ErreurLigneIa>;
    }
  | {
      readonly ok: false;
      readonly raison:
        "vide" | "trop_gros" | "pas_csv" | "colonnes_manquantes" | "aucune_ligne_valide";
      readonly attendu?: string;
    };

const normaliser = (h: string): string =>
  h
    .replace(/^﻿/, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const COL = {
  date: ["date", "jour", "day"],
  page: [
    "page",
    "pages",
    "url",
    "top pages",
    "pages les plus populaires",
    "page citee",
    "pages citees",
    "cited page",
    "cited pages",
    "cited url",
    "page url",
  ],
  clics: ["clicks", "clics", "total clicks"],
  impressions: ["impressions", "affichages", "total impressions"],
  citations: [
    "citations",
    "citation",
    "citation count",
    "total citations",
    "nombre de citations",
    "cited",
    "times cited",
  ],
} as const;

/**
 * Mots-clés du repli tolérant : si aucun nom exact ne correspond, un en-tête qui CONTIENT le mot (sans mot
 * d'exclusion) est retenu (« Total des clics », « Clics (30 j) », « Impressions IA »…).
 */
const MOTS = {
  date: { contient: ["date", "jour", "day", "periode"], exclut: [] as string[] },
  page: { contient: ["page", "url"], exclut: ["requete", "query", "prompt"] },
  clics: { contient: ["clic", "click"], exclut: ["taux", "rate", "ctr"] },
  impressions: { contient: ["impression", "affichage"], exclut: ["taux", "rate"] },
  citations: { contient: ["citation"], exclut: ["requete", "query", "prompt"] },
} as const;

type CleColonne = keyof typeof MOTS;

const trouver = (entetes: readonly string[], cle: CleColonne): number => {
  const exact = entetes.findIndex((h) => (COL[cle] as readonly string[]).includes(h));
  if (exact >= 0) return exact;
  const { contient, exclut } = MOTS[cle];
  return entetes.findIndex(
    (h) =>
      contient.some((m) => h.includes(m)) &&
      !(exclut as readonly string[]).some((m) => h.includes(m)),
  );
};

function detecterSeparateur(texte: string): string {
  const premiere = texte.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? "";
  const n = (c: string) => premiere.split(c).length - 1;
  const [pv, tab, vir] = [n(";"), n("\t"), n(",")];
  if (pv > vir && pv >= tab) return ";";
  if (tab > vir) return "\t";
  return ",";
}

/**
 * Nombre d'un export, entier ou décimal : « 12,5 » et « 12.5 » valent 12,5 ; « 1 234 », « 1.234 » et
 * « 1,234 » (trois chiffres après l'unique séparateur, partie entière de 1 à 3 chiffres hors zéro) valent 1234 ;
 * « 1.234,5 » et « 1,234.5 » valent 1234,5 (le dernier séparateur est la virgule décimale). Autre forme → null.
 */
export function lireNombre(brut: string | undefined): number | null {
  const s = (brut ?? "").replace(/[\s  ]/g, "");
  if (!/^\d[\d.,]*$/.test(s) || s.length > 20) return null;
  const separateurs: string[] = s.match(/[.,]/g) ?? [];
  let entier = s;
  let decimale = "";
  if (separateurs.length > 0) {
    const dernier = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
    const sep = s[dernier]!;
    const avant = s.slice(0, dernier);
    const apres = s.slice(dernier + 1);
    const lesDeux = separateurs.includes(".") && separateurs.includes(",");
    const milliersSeuls = /^[1-9]\d{0,2}(?:[.,]\d{3})*$/.test(avant);
    if (!/^\d+$/.test(apres)) return null;
    if (lesDeux) {
      // « 1.234,5 » / « 1,234.5 » : les séparateurs d'avant sont tous de l'autre sorte, par groupes de trois.
      if (avant.includes(sep) || !milliersSeuls) return null;
      entier = avant.replace(/[.,]/g, "");
      decimale = apres;
    } else if (separateurs.length > 1) {
      // « 1.234.567 » : milliers seulement.
      if (!/^[1-9]\d{0,2}(?:[.,]\d{3})+$/.test(s)) return null;
      entier = s.replace(/[.,]/g, "");
    } else if (apres.length === 3 && /^[1-9]\d{0,2}$/.test(avant)) {
      entier = avant + apres; // « 1,234 » : milliers.
    } else {
      entier = avant;
      decimale = apres; // « 12,5 », « 0,125 » : décimale.
    }
  }
  if (!/^\d{1,12}$/.test(entier)) return null;
  return Number(decimale ? `${entier}.${decimale}` : entier);
}

function lireDate(brut: string | undefined): string | null {
  const s = (brut ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s);
  const [a, m, j] = iso ? [iso[1]!, iso[2]!, iso[3]!] : fr ? [fr[3]!, fr[2]!, fr[1]!] : [];
  if (!a || !m || !j) return null;
  const d = new Date(`${a}-${m}-${j}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== `${a}-${m}-${j}`
    ? null
    : `${a}-${m}-${j}`;
}

const somme = (a: number | null, b: number | null): number | null =>
  a === null && b === null ? null : Math.round(((a ?? 0) + (b ?? 0)) * 1000) / 1000;

export function lireExportIa(source: SourceIa, contenu: string): ResultatLectureIa {
  if (contenu.replace(/^﻿/, "").trim() === "") return { ok: false, raison: "vide" };
  if (contenu.length > TAILLE_MAX_OCTETS) return { ok: false, raison: "trop_gros" };
  // Classeur/archive, PDF, page web, JSON ou binaire : on le dit, sans parler de colonnes.
  if (/^\uFEFF?\s*(PK\u0003|%PDF|<|\{|\[)/.test(contenu) || contenu.includes("\u0000"))
    return { ok: false, raison: "pas_csv" };
  const { headers, rows } = parseCsvRows(contenu, detecterSeparateur(contenu));
  const n = headers.map(normaliser);
  const iDate = trouver(n, "date");
  const iPage = trouver(n, "page");
  const iClics = source === "google" ? trouver(n, "clics") : -1;
  const iImpr = source === "google" ? trouver(n, "impressions") : -1;
  const iCit = source === "bing" ? trouver(n, "citations") : -1;
  // Indispensable : au moins une mesure, ET une date ou une page pour savoir « quand » ou « où ».
  const mesure = source === "google" ? iClics >= 0 || iImpr >= 0 : iCit >= 0;
  if (!mesure || (iDate < 0 && iPage < 0)) {
    return {
      ok: false,
      raison: "colonnes_manquantes",
      attendu:
        source === "google"
          ? "une colonne Clics ou Impressions, et une colonne Date ou Page"
          : "une colonne Citations, et une colonne Date ou Page",
    };
  }
  const erreurs: ErreurLigneIa[] = [];
  let nbRefusees = 0;
  const refuser = (ligne: number, raison: string) => {
    nbRefusees++;
    if (erreurs.length < ERREURS_MAX) erreurs.push({ ligne, raison });
  };
  const jours = new Map<
    string,
    { clics: number | null; impressions: number | null; citations: number | null }
  >();
  const pages = new Map<
    string,
    { clics: number | null; impressions: number | null; citations: number | null }
  >();
  const total = {
    clics: null as number | null,
    impressions: null as number | null,
    citations: null as number | null,
  };
  let nbLignes = 0;
  for (const [k, brutes] of rows.slice(0, LIGNES_MAX).entries()) {
    const ligne = k + 1;
    const clics = iClics >= 0 ? lireNombre(brutes[iClics]) : null;
    const impressions = iImpr >= 0 ? lireNombre(brutes[iImpr]) : null;
    const citations = iCit >= 0 ? lireNombre(brutes[iCit]) : null;
    if (clics === null && impressions === null && citations === null) {
      refuser(ligne, "aucune mesure lisible");
      continue;
    }
    const jour = iDate >= 0 ? lireDate(brutes[iDate]) : null;
    if (iDate >= 0 && jour === null) {
      refuser(ligne, "date illisible");
      continue;
    }
    const page = iPage >= 0 ? cheminSeul(brutes[iPage] ?? "") : null;
    if (iPage >= 0 && page === null) {
      refuser(ligne, "page illisible");
      continue;
    }
    nbLignes++;
    const ajouter = (
      m: Map<
        string,
        { clics: number | null; impressions: number | null; citations: number | null }
      >,
      cle: string,
    ) => {
      const c = m.get(cle) ?? { clics: null, impressions: null, citations: null };
      m.set(cle, {
        clics: somme(c.clics, clics),
        impressions: somme(c.impressions, impressions),
        citations: somme(c.citations, citations),
      });
    };
    if (jour) ajouter(jours, jour);
    if (page) ajouter(pages, page);
    total.clics = somme(total.clics, clics);
    total.impressions = somme(total.impressions, impressions);
    total.citations = somme(total.citations, citations);
  }
  if (nbLignes === 0) return { ok: false, raison: "aucune_ligne_valide" };
  const parJour = [...jours.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([jour, v]) => ({ jour, ...v }));
  const poids = (p: {
    clics: number | null;
    impressions: number | null;
    citations: number | null;
  }): number => (p.citations ?? 0) || (p.clics ?? 0) || (p.impressions ?? 0);
  const top = [...pages.entries()]
    .map(([page, v]) => ({ page, ...v }))
    .sort((a, b) => poids(b) - poids(a) || a.page.localeCompare(b.page))
    .slice(0, PAGES_GARDEES);
  return {
    ok: true,
    source,
    nbLignes,
    nbRefusees,
    debut: parJour[0]?.jour ?? null,
    fin: parJour[parJour.length - 1]?.jour ?? null,
    total,
    parJour,
    pages: top,
    erreurs,
  };
}
