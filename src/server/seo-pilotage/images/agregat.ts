/** Agrégat du contrôle des images (lot 30). PUR : par type de page, par défaut, pires pages. */
import { typePageDepuisChemin, type TypePage } from "../donnees/types-page";
import {
  DEFAUTS_ALT_MANQUANT,
  DEFAUTS_IMAGE,
  DEFAUTS_PAGE,
  type DefautImage,
  type DefautPage,
} from "./analyse";

/** Au-delà de cette part d'images sans texte alternatif dans un type, on alerte. */
export const SEUIL_ALERTE_ALT = 0.1;
export const PIRES_PAGES_MAX = 20;

export interface ReleveChemin {
  readonly chemin: string;
  readonly type: TypePage;
  readonly images: number;
  readonly defauts: Readonly<Partial<Record<DefautImage, number>>>;
  readonly defautsPage: readonly DefautPage[];
}

export interface AgregatType {
  readonly type: TypePage;
  readonly pages: number;
  readonly images: number;
  readonly defauts: Readonly<Partial<Record<DefautImage | DefautPage, number>>>;
  /** Part d'images sans texte alternatif ; `null` si le type n'a aucune image (jamais 0). */
  readonly partAltManquante: number | null;
  readonly alerte: boolean;
}

export interface PirePage {
  readonly chemin: string;
  readonly defauts: number;
}

export interface AgregatImages {
  readonly parType: readonly AgregatType[];
  readonly parDefaut: Readonly<Partial<Record<DefautImage | DefautPage, number>>>;
  readonly piresPages: readonly PirePage[];
  readonly typesEnAlerte: readonly TypePage[];
}

export function releverChemin(
  chemin: string,
  images: ReadonlyArray<{ readonly defauts: readonly DefautImage[] }>,
  defautsPage: readonly DefautPage[],
): ReleveChemin {
  const defauts: Partial<Record<DefautImage, number>> = {};
  for (const i of images) for (const d of i.defauts) defauts[d] = (defauts[d] ?? 0) + 1;
  return {
    chemin,
    type: typePageDepuisChemin(chemin),
    images: images.length,
    defauts,
    defautsPage,
  };
}

export function agreger(releves: readonly ReleveChemin[]): AgregatImages {
  const types = new Map<TypePage, ReleveChemin[]>();
  for (const r of releves) types.set(r.type, [...(types.get(r.type) ?? []), r]);

  const parDefaut: Partial<Record<DefautImage | DefautPage, number>> = {};
  const parType: AgregatType[] = [];
  for (const [type, liste] of types) {
    const defauts: Partial<Record<DefautImage | DefautPage, number>> = {};
    let images = 0;
    for (const r of liste) {
      images += r.images;
      for (const d of DEFAUTS_IMAGE) {
        const n = r.defauts[d] ?? 0;
        if (n) {
          defauts[d] = (defauts[d] ?? 0) + n;
          parDefaut[d] = (parDefaut[d] ?? 0) + n;
        }
      }
      for (const d of r.defautsPage) {
        defauts[d] = (defauts[d] ?? 0) + 1;
        parDefaut[d] = (parDefaut[d] ?? 0) + 1;
      }
    }
    const sansAlt = DEFAUTS_ALT_MANQUANT.reduce((s, d) => s + (defauts[d] ?? 0), 0);
    const part = images > 0 ? sansAlt / images : null;
    parType.push({
      type,
      pages: liste.length,
      images,
      defauts,
      partAltManquante: part,
      alerte: part !== null && part > SEUIL_ALERTE_ALT,
    });
  }
  parType.sort((a, b) => a.type.localeCompare(b.type));

  const piresPages = releves
    .map((r) => ({
      chemin: r.chemin,
      defauts: DEFAUTS_IMAGE.reduce((s, d) => s + (r.defauts[d] ?? 0), 0) + r.defautsPage.length,
    }))
    .filter((p) => p.defauts > 0)
    .sort((a, b) => b.defauts - a.defauts || a.chemin.localeCompare(b.chemin))
    .slice(0, PIRES_PAGES_MAX);

  return {
    parType,
    parDefaut,
    piresPages,
    typesEnAlerte: parType.filter((t) => t.alerte).map((t) => t.type),
  };
}

export { DEFAUTS_PAGE };
