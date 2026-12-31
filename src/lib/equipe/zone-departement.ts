/**
 * Page publique d'un département (G5) : composition PURE (aucun accès base, aucun React).
 *
 * Règle de Will (13/12/2026) : chaque département a TOUJOURS sa page. On y liste TOUS les apporteurs
 * publiés et indexables du département (aucun plafond). S'il y en a moins de `SEUIL_PROCHES`, on
 * complète avec les plus proches : départements limitrophes d'abord, puis le reste de la région.
 * Une ville masquée par son apporteur n'apparaît jamais (même règle que `versCollaborateurZone`).
 */
import { getRegionByDepartement } from "@/content/villes/core";

import type { MembrePublic } from "./depuis-membre";
import { nomDepartement, localiserDansDepartement } from "./departements";
import { codeDepartementNormal, departementsLimitrophes } from "./departements-limitrophes";
import { membresIndexablesEquipe } from "./hub";
import { versCollaborateurZone, type CollaborateurZone } from "./zone";

/** En dessous de ce nombre de personnes dans le département, on montre aussi les plus proches. */
export const SEUIL_PROCHES = 3;
/** Nombre de personnes de la zone voisine montrées au plus. */
export const PLAFOND_PROCHES = 3;

export interface CollaborateursDepartement {
  code: string;
  /** Tous les collaborateurs du département, triés par prénom, sans plafond. */
  liste: CollaborateurZone[];
  /** Zone voisine (limitrophes puis région), seulement si `liste` compte moins de `SEUIL_PROCHES`. */
  proches: CollaborateurZone[];
}

function codeDuMembre(m: Pick<MembrePublic, "departmentCode">): string | null {
  return codeDepartementNormal(m.departmentCode);
}

const parPrenom = (a: MembrePublic, b: MembrePublic) =>
  a.firstName.localeCompare(b.firstName, "fr") || a.slug.localeCompare(b.slug);

export function collaborateursDuDepartement(
  membres: ReadonlyArray<MembrePublic>,
  codeBrut: string,
): CollaborateursDepartement | null {
  const code = codeDepartementNormal(codeBrut);
  if (!code) return null;
  const indexables = membresIndexablesEquipe(membres);
  const ici = indexables.filter((m) => codeDuMembre(m) === code).sort(parPrenom);
  const liste = ici.map((m) => versCollaborateurZone(m));
  if (liste.length >= SEUIL_PROCHES) return { code, liste, proches: [] };

  const limitrophes = new Set(departementsLimitrophes(code));
  const region = getRegionByDepartement(code);
  const memeRegion = new Set((region?.departements ?? []).filter((c) => c !== code));
  const autres = indexables.filter((m) => {
    const c = codeDuMembre(m);
    return c !== null && c !== code;
  });
  // Limitrophes d'abord, puis le reste de la région ; dans chaque groupe : code puis prénom ; aucun doublon.
  const ordre = (m: MembrePublic) => {
    const c = codeDuMembre(m) ?? "";
    return [c, m] as const;
  };
  const groupe = (garde: (c: string) => boolean) =>
    autres
      .filter((m) => garde(codeDuMembre(m) ?? ""))
      .map(ordre)
      .sort(([ca, a], [cb, b]) => ca.localeCompare(cb) || parPrenom(a, b))
      .map(([, m]) => m);
  const vus = new Set<string>();
  const proches: CollaborateurZone[] = [];
  for (const m of [
    ...groupe((c) => limitrophes.has(c)),
    ...groupe((c) => memeRegion.has(c) && !limitrophes.has(c)),
  ]) {
    if (vus.has(m.slug)) continue;
    vus.add(m.slug);
    proches.push(versCollaborateurZone(m));
    if (proches.length >= PLAFOND_PROCHES) break;
  }
  return { code, liste, proches };
}

/** Pluriel et accord de « collaborateur » pour une liste (jamais le mot « membre »). */
function libelleNombre(n: number): string {
  return n === 1
    ? "un collaborateur ou une collaboratrice"
    : `${n} collaborateurs et collaboratrices`;
}

/**
 * Phrase-réponse en tête de page (25 à 40 mots). Elle dit toujours la vérité sur ce qui est affiché :
 * des personnes du département, et/ou une personne de la zone voisine qui répond.
 */
export function phraseReponseDepartement(code: string, nbIci: number): string {
  const lieu = localiserDansDepartement(code) ?? "dans ce département";
  if (nbIci === 0) {
    return `Aucun collaborateur ni aucune collaboratrice Axion-IA.com n'est encore publié ${lieu}. Un collaborateur ou une collaboratrice Axion-IA.com de la zone voisine vous répond, et la Journée IA se tient dans vos locaux, partout en France.`;
  }
  const suite =
    nbIci < SEUIL_PROCHES
      ? " Un collaborateur ou une collaboratrice Axion-IA.com de la zone voisine vous répond aussi."
      : " Chacun présente la Journée IA aux dirigeants de la zone, et le travail est réalisé par Axion-IA.com.";
  return `Axion-IA.com compte ${libelleNombre(nbIci)} ${lieu}.${suite} La Journée IA se tient dans vos locaux.`;
}

export function titreDepartement(code: string): string {
  return `Collaborateurs Axion-IA.com ${localiserDansDepartement(code) ?? ""}`.trim();
}

export function descriptionDepartement(code: string): string {
  const l = localiserDansDepartement(code) ?? "en France";
  // Plusieurs rédactions : la première qui tient entre 140 et 158 signes (longueur d'un nom de département très variable).
  const variantes = [
    `Collaborateurs et collaboratrices Axion-IA.com ${l} : photo, métier et fiche de chacun. Une personne de la zone voisine vous répond aussi.`,
    `Collaborateurs Axion-IA.com ${l} : photo, métier et fiche de chacun. Une personne de la zone voisine vous répond aussi, et la Journée IA se tient dans vos locaux.`,
    `Collaborateurs et collaboratrices Axion-IA.com ${l} : photo, métier et fiche de chacun. Une personne de la zone voisine vous répond aussi, partout en France.`,
    `Collaborateurs Axion-IA.com ${l} : photo, métier et fiche de chacun. Une personne de la zone voisine vous répond aussi.`,
  ];
  return variantes.find((v) => v.length >= 140 && v.length <= 158) ?? variantes[0] ?? "";
}

export function nomDepartementAffiche(code: string): string {
  const n = nomDepartement(code) ?? code;
  return n.replace(/^(le |la |les |l')/, "").replace(/^./, (c) => c.toUpperCase());
}
