/**
 * Registre versionné des méta (titre, description) réécrites DANS LE CODE pour des pages statiques
 * (lot 23). La session SEO-META y ajoute une entrée à chaque PR qui change un titre ou une
 * description ; la tâche `meta-statiques` en fait une ligne `SeoModification` pour que la mesure
 * d'effets J+21 / J+28 la suive comme une modification d'article.
 *
 * Entrée : `{ url: "/fr/...", champ: "title" | "description" | "alt", avant, apres, misEnLigneLe:
 * "AAAA-MM-JJ", pr: number }`. L'URL est RELATIVE (jamais d'URL externe), normalisée par
 * `normaliserChemin`. Une entrée invalide est ignorée (comptée), jamais une erreur : un registre
 * mal rempli ne doit pas arrêter le pilotage.
 */
import { z } from "zod";

import { normaliserChemin } from "../donnees";
import registreBrut from "./registre.json";

export const CHAMPS_META = ["title", "description", "alt"] as const;
export type ChampMeta = (typeof CHAMPS_META)[number];

/** `SeoModification.cibleId` est un VarChar(120). */
export const CIBLE_ID_MAX = 120;
export const ENTREES_MAX = 500;

const jourValide = (s: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

export const EntreeMetaSchema = z.object({
  url: z.string().min(1).max(500),
  champ: z.enum(CHAMPS_META),
  avant: z.string().max(1000),
  apres: z.string().min(1).max(1000),
  misEnLigneLe: z.string().refine(jourValide, "date AAAA-MM-JJ"),
  pr: z.number().int().positive(),
});

export interface EntreeMeta {
  /** Chemin normalisé, relatif, commençant par `/fr`. */
  readonly chemin: string;
  readonly champ: ChampMeta;
  readonly avant: string;
  readonly apres: string;
  readonly misEnLigneLe: string;
  readonly pr: number;
}

export interface RegistreLu {
  readonly entrees: ReadonlyArray<EntreeMeta>;
  readonly ignorees: number;
}

/**
 * Identifiant de la ligne. L'index unique partiel `(cible_type, cible_id)` sur les états
 * proposée/appliquée interdit deux lignes appliquées pour un même identifiant : le champ et la
 * date en font partie, pour qu'un titre ET une description (ou deux réécritures successives)
 * d'une même page coexistent. Le chemin reste en tête.
 */
export const cibleIdMeta = (e: Pick<EntreeMeta, "chemin" | "champ" | "misEnLigneLe">): string =>
  `${e.chemin}#${e.champ}#${e.misEnLigneLe}`;

/** Valide un registre brut ; ne lève jamais. */
export function lireRegistre(brut: unknown): RegistreLu {
  if (!Array.isArray(brut)) return { entrees: [], ignorees: 0 };
  const entrees: EntreeMeta[] = [];
  let ignorees = 0;
  for (const item of brut.slice(0, ENTREES_MAX)) {
    const p = EntreeMetaSchema.safeParse(item);
    // Relatif seulement : ni URL complète, ni « //hôte ».
    // (le chemin brut doit déjà être français : `normaliserChemin` réécrit `/en/...` en `/fr/...`)
    if (!p.success || !/^\/fr(\/|$)/i.test(p.data.url)) {
      ignorees += 1;
      continue;
    }
    const chemin = normaliserChemin(p.data.url);
    if (!chemin || !/^\/fr(\/|$)/.test(chemin)) {
      ignorees += 1;
      continue;
    }
    const entree: EntreeMeta = {
      chemin,
      champ: p.data.champ,
      avant: p.data.avant,
      apres: p.data.apres,
      misEnLigneLe: p.data.misEnLigneLe,
      pr: p.data.pr,
    };
    if (cibleIdMeta(entree).length > CIBLE_ID_MAX) {
      ignorees += 1;
      continue;
    }
    entrees.push(entree);
  }
  ignorees += Math.max(0, brut.length - ENTREES_MAX);
  return { entrees, ignorees };
}

/** Le registre versionné (tableau vide au départ). */
export const REGISTRE_META: ReadonlyArray<unknown> = registreBrut as ReadonlyArray<unknown>;

/** Chemins du registre valide : jamais des témoins de la mesure. */
export const cheminsDuRegistre = (brut: unknown = REGISTRE_META): string[] => [
  ...new Set(lireRegistre(brut).entrees.map((e) => e.chemin)),
];
