/**
 * Contrôles SEO « locaux » d'une page (lot 11) : code pur, aucun accès base, aucun réseau, aucun modèle.
 * Ils vérifient que la page « parle » de sa zone sans bourrage, à partir du plan de l'analyste local (lot 8).
 * Sans plan (analyse éteinte), l'appelant n'appelle rien : l'examen reste celui d'avant.
 * Codes seulement en sortie : jamais un prénom, un nom ni un extrait de texte.
 */
import { getRegionByDepartement } from "@/content/villes/core";
import type { Constat } from "./mesures";

/** Le mot-clé principal, pris tel quel, ne revient pas plus de ce nombre de fois dans les textes de la personne. */
export const MOT_CLE_OCCURRENCES_MAX = 4;

export interface EntreeSeoLocal {
  /** Mots-clés du plan local ; le premier est le principal. */
  readonly motsCles: ReadonlyArray<string>;
  readonly titre: string;
  readonly meta: string;
  readonly h1: string;
  /** Textes de la personne, par question. */
  readonly sections: Readonly<Record<string, string>>;
  /** « à Lyon », « en Isère » ; `null` : aucun lieu affiché (jamais une ville masquée). */
  readonly lieu: string | null;
}

export function normaliserLocal(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const MOTS_VIDES = new Set([
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "en",
  "et",
  "pour",
  "sur",
  "au",
  "aux",
  "un",
  "une",
  "d",
  "l",
  "a",
]);

const sansPluriel = (t: string): string => t.replace(/(s|x)$/, "");

function jetonsUtiles(s: string): string[] {
  return normaliserLocal(s)
    .split(" ")
    .filter((t) => t !== "" && !MOTS_VIDES.has(t))
    .map(sansPluriel);
}

/** Tous les mots utiles du mot-clé figurent dans le texte (pluriel et accents tolérés). */
export function motCleDansTexte(motCle: string, texte: string): boolean {
  const voulus = jetonsUtiles(motCle);
  if (voulus.length === 0) return false;
  const presents = new Set(jetonsUtiles(texte));
  return voulus.every((t) => presents.has(t));
}

/** Occurrences de l'expression exacte (mots dans l'ordre, pluriel et accents tolérés). */
export function compterOccurrences(motCle: string, texte: string): number {
  const mots = normaliserLocal(motCle)
    .split(" ")
    .filter(Boolean)
    .map((m) => `${sansPluriel(m).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:s|x)?`);
  if (mots.length === 0) return 0;
  const re = new RegExp(`(?:^| )${mots.join(" ")}(?= |$)`, "g");
  return (normaliserLocal(texte).match(re) ?? []).length;
}

/** « à Lyon » → « Lyon » ; « dans les Hauts-de-Seine » → « Hauts-de-Seine ». */
export function nomDuLieu(lieu: string): string {
  return lieu.replace(/^\s*(?:à|en|au|aux|dans\s+(?:les|le|la|l['’]))\s*/i, "").trim();
}

/**
 * Contrôles du code. Gravités fixées dans `codes.ts` (jamais rendues par un modèle) :
 * - `seo_motcle_absent` : le mot-clé principal n'est ni dans le titre, le H1, la description, ni dans la présentation ;
 * - `seo_lieu_tete` : le lieu affiché n'est nulle part dans la tête de page ;
 * - `seo_motcle_bourrage` : le mot-clé principal revient trop souvent dans les textes de la personne.
 */
export function constatsSeoLocal(e: EntreeSeoLocal): Constat[] {
  const c: Constat[] = [];
  const principal = e.motsCles[0]?.trim() ?? "";
  const presentation = e.sections["presentation"] ?? "";
  const tete = [e.titre, e.h1, e.meta, presentation].join(" ");

  if (principal !== "") {
    if (!motCleDansTexte(principal, tete)) {
      c.push({ code: "seo_motcle_absent", section: "presentation" });
    }
    let pire: { id: string; n: number } | null = null;
    let total = 0;
    for (const [id, t] of Object.entries(e.sections)) {
      const n = compterOccurrences(principal, t);
      total += n;
      if (n > 0 && (pire === null || n > pire.n)) pire = { id, n };
    }
    if (total > MOT_CLE_OCCURRENCES_MAX && pire !== null) {
      c.push({ code: "seo_motcle_bourrage", section: pire.id });
    }
  }

  if (e.lieu !== null) {
    const nom = nomDuLieu(e.lieu);
    if (nom !== "" && !normaliserLocal(tete).includes(normaliserLocal(nom))) {
      c.push({ code: "seo_lieu_tete", section: "presentation" });
    }
  }
  return c;
}

/**
 * Maillage vers la zone : la page de la région (`/fr/implantations/<région>`) doit exister pour le
 * département de la personne. Département inconnu : rien à vérifier (aucun lieu n'est affiché).
 */
export function constatsMaillageZone(m: { departmentCode: string | null }): Constat[] {
  if (!m.departmentCode) return [];
  return getRegionByDepartement(m.departmentCode)
    ? []
    : [{ code: "seo_maillage_zone", section: null }];
}
