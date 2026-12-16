/**
 * Filtre PUR de la carte de France (G7) : une région ou un département. Aucun import serveur, utilisable par
 * la source (`carte-source.ts`) comme par le composant `CarteHub`.
 *
 * Une fiche sans département n'a pas de point : elle n'est dans AUCUNE variante.
 */
import { REGIONS } from "@/content/regions";
import type { FichePublique } from "./types";

export interface FiltreCarte {
  /** Slug de région (`REGIONS[].slug`). */
  region?: string;
  /** Code de département (« 38 », « 2A », « 974 »). */
  departement?: string;
}

const normaliser = (c: string | null | undefined): string => {
  const v = (c ?? "").trim().toUpperCase();
  return /^\d$/.test(v) ? `0${v}` : v;
};

export function filtrerFichesCarte(
  fiches: ReadonlyArray<FichePublique>,
  filtre: FiltreCarte = {},
): FichePublique[] {
  const deps = filtre.region
    ? new Set((REGIONS.find((r) => r.slug === filtre.region)?.departements ?? []).map(normaliser))
    : null;
  const dep = filtre.departement ? normaliser(filtre.departement) : null;
  return fiches.filter((f) => {
    const d = normaliser(f.departement);
    if (d === "") return false;
    if (deps && !deps.has(d)) return false;
    if (dep && d !== dep) return false;
    return true;
  });
}
