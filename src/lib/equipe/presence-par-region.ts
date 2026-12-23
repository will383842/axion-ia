/**
 * Présence des apporteurs par région (module PUR), pour la page « Rejoindre l'équipe » (F3).
 *
 * Aucune donnée inventée : les comptes viennent des fiches réellement publiées dont le point est
 * sur la carte du hub (`showOnMap`, département connu, ni le dirigeant ni une identité réservée) :
 * MÊME source et MÊME règle que la carte du hub (`listMapPoints` + `estPlacable`), toutes catégories.
 * Une région sans fiche est « place libre ». Le département se lit dans `departmentCode` (jamais deviné).
 */
import { REGIONS } from "@/content/regions";
import { projeter } from "./geo";
import { codeDepartementConnu } from "./presence";
import { villePublique } from "./depuis-membre";
import { SLUGS_RESERVES } from "./regles";
import type { MembrePublic } from "./depuis-membre";

export type MembreRegion = Pick<
  MembrePublic,
  | "slug"
  | "category"
  | "showOnMap"
  | "firstName"
  | "departmentCode"
  | "afficherVille"
  | "citySlug"
  | "locationLabel"
>;

export interface PersonneRegion {
  slug: string;
  prenom: string;
  /** Ville publique (choisie par la personne), sinon `null`. */
  ville: string | null;
}

export interface PresenceRegion {
  slug: string;
  nom: string;
  /** Position du chef-lieu dans le repère de la carte ; `null` si hors cadre. */
  x: number | null;
  y: number | null;
  presents: number;
  personnes: PersonneRegion[];
}

/** Régions de métropole, dans l'ordre de la source. */
export function composerPresenceRegions(membres: ReadonlyArray<MembreRegion>): PresenceRegion[] {
  const metropole = REGIONS.filter((r) => r.type === "metropole");
  const parRegion = new Map<string, PersonneRegion[]>();
  for (const m of membres) {
    if (!m.showOnMap || SLUGS_RESERVES.includes(m.slug)) continue;
    const code = codeDepartementConnu(m.departmentCode);
    if (!code) continue;
    const region = metropole.find((r) => r.departements.includes(code));
    if (!region) continue;
    const liste = parRegion.get(region.slug) ?? [];
    liste.push({ slug: m.slug, prenom: m.firstName, ville: villePublique(m) });
    parRegion.set(region.slug, liste);
  }
  return metropole.map((r) => {
    const personnes = parRegion.get(r.slug) ?? [];
    const p = projeter(r.geo.lat, r.geo.lon);
    return {
      slug: r.slug,
      nom: r.nameFr,
      x: p?.x ?? null,
      y: p?.y ?? null,
      presents: personnes.length,
      personnes,
    };
  });
}

export function regionsPresentes(presence: ReadonlyArray<PresenceRegion>): number {
  return presence.filter((r) => r.presents > 0).length;
}
