/**
 * Collaborateurs d'une région ou d'une ville (L-REG). Module PUR : aucun accès base, aucun React,
 * aucun `next/*` (utilisable depuis le worker pour les chemins à purger).
 */
import { getRegionByDepartement, getVilleCore, isVilleIndexable } from "@/content/villes/core";
import { getRegion } from "@/content/regions";

import { ficheDepuisMembre, villePublique, type MembrePublic } from "./depuis-membre";
import { nomDepartement } from "./departements";
import { codeDepartementNormal } from "./departements-limitrophes";
import { membresIndexablesEquipe } from "./hub";
import { fichePublique } from "./regles";
import type { Accord, FichePublique } from "./types";

export const PLAFOND_REGION = 12;
export const PLAFOND_VILLE = 3;

export interface CollaborateurZone {
  slug: string;
  fiche: FichePublique;
  accord: Accord;
  /** Intitulé en vigueur (jamais vide : repli « Collaborateur »). */
  intitule: string;
  /** Ville si la personne l'a choisie, sinon son département. */
  lieu: string;
}

/** Chemin (avec la locale) de la page publique d'un département. Le code y est en minuscules (« 2a »). */
export function cheminDepartement(regionSlug: string, code: string): string {
  return `/fr/implantations/${regionSlug}/departement/${code.toLowerCase()}`;
}

export interface ZoneDemandee {
  regionSlug: string;
  citySlug?: string;
}

/** Ligne d'une carte-personne ; la ville n'y est jamais celle d'un apporteur qui l'a masquée. */
export function versCollaborateurZone(m: MembrePublic): CollaborateurZone {
  const publique = fichePublique(ficheDepuisMembre(m).fiche) as FichePublique;
  return {
    slug: m.slug,
    fiche: publique,
    accord: publique.accord,
    intitule: publique.fonction.trim(),
    lieu: villePublique(m) ?? nomDepartement(m.departmentCode) ?? "",
  };
}

function regionDuMembre(m: Pick<MembrePublic, "departmentCode">): string | null {
  if (!m.departmentCode) return null;
  return getRegionByDepartement(m.departmentCode)?.slug ?? null;
}

/**
 * Membres publiés ET indexables de la zone, triés par prénom. Une ville masquée (`afficherVille` faux)
 * n'apparaît JAMAIS sur une page de ville ; elle reste présente sur sa région.
 * `total` : nombre avant plafond (lien « Voir tous les collaborateurs »).
 */
export function collaborateursDeLaZone(
  membres: ReadonlyArray<MembrePublic>,
  zone: ZoneDemandee,
): CollaborateurZone[];
export function collaborateursDeLaZone(
  membres: ReadonlyArray<MembrePublic>,
  zone: ZoneDemandee,
  options: { avecTotal: true },
): { liste: CollaborateurZone[]; total: number };
export function collaborateursDeLaZone(
  membres: ReadonlyArray<MembrePublic>,
  zone: ZoneDemandee,
  options?: { avecTotal: true },
): CollaborateurZone[] | { liste: CollaborateurZone[]; total: number } {
  const dansLaZone = membresIndexablesEquipe(membres).filter((m) => {
    if (regionDuMembre(m) !== zone.regionSlug) return false;
    if (zone.citySlug === undefined) return true;
    return m.citySlug === zone.citySlug && m.afficherVille && villePublique(m) !== null;
  });
  const tries = [...dansLaZone].sort((a, b) => a.firstName.localeCompare(b.firstName, "fr"));
  const plafond = zone.citySlug === undefined ? PLAFOND_REGION : PLAFOND_VILLE;
  const liste = tries.slice(0, plafond).map(versCollaborateurZone);
  return options?.avecTotal ? { liste, total: tries.length } : liste;
}

/** « en Bretagne », « dans les Hauts-de-France », « dans le Grand Est » : la région après « collaborateurs ». */
export function enRegion(nom: string): string {
  if (nom === "Hauts-de-France" || nom === "Pays de la Loire") return `dans les ${nom}`;
  if (nom === "Grand Est") return `dans le ${nom}`;
  if (nom === "La Réunion") return `à ${nom}`;
  if (nom === "Corse") return "en Corse";
  return `en ${nom}`;
}

/** « à Rennes » depuis le slug de la ville ; `null` si la ville est inconnue. */
export function aVille(citySlug: string): string | null {
  const nom = getVilleCore(citySlug)?.nameFr;
  return nom ? `à ${nom}` : null;
}

export function nomRegion(regionSlug: string): string | null {
  return getRegion(regionSlug)?.nameFr ?? null;
}

/**
 * Chemins de région et de ville à purger quand une fiche est publiée, retirée ou modifiée.
 * La ville n'y figure que si la personne l'a choisie ET que sa page est indexée.
 */
export function cheminsZoneCollaborateur(z: {
  departmentCode: string | null;
  citySlug: string | null;
  afficherVille: boolean;
}): string[] {
  const region = z.departmentCode ? getRegionByDepartement(z.departmentCode) : undefined;
  if (!region) return [];
  const chemins = [`/fr/implantations/${region.slug}`];
  const dep = codeDepartementNormal(z.departmentCode);
  if (dep) chemins.push(cheminDepartement(region.slug, dep));
  if (z.afficherVille && z.citySlug && isVilleIndexable(z.citySlug)) {
    chemins.push(`/fr/implantations/${region.slug}/${z.citySlug}`);
  }
  return chemins;
}
