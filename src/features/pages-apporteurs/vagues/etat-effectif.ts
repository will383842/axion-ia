/**
 * État PUBLIC effectif des pages d'apporteurs : les quatorze pages du code + celles ouvertes en base. SERVEUR SEULEMENT.
 *
 * La dernière lecture réussie est gardée en mémoire du processus : une panne ne referme aucune page déjà vue
 * ouverte. Base en panne sans aucune lecture réussie : on LÈVE (jamais un 404) ; les pages hors des groupes
 * (les quatorze du code) n'ont pas besoin de la base pour rester servies.
 * Chaque page venue de la base est validée SEULE : une page invalide est ignorée, les autres restent en ligne.
 */
import "server-only";

import { cache } from "react";

import { prisma } from "@/lib/prisma";

import { etatReel, lireContenu, pagesOuvertes, type EtatPublication } from "../publication";
import { JAMAIS_OUVERTES, RETIREES } from "./config";
import {
  PREFIXE_CLE_PAGE,
  lirePagesOuvertes,
  ouvrableParLaBase,
  type LigneReglage,
  type PageEnBase,
} from "./etat";

/** Sur `globalThis` : Next peut charger ce module plusieurs fois dans un même processus. */
const porteur = globalThis as unknown as { apporteursPagesOuvertes?: Map<string, unknown> };

/** Pour les tests. */
export function oublierPages(): void {
  delete porteur.apporteursPagesOuvertes;
}

/** Construction du site, ou base bouchon : les seules pages du code. */
const sansBase = (): boolean =>
  process.env.NEXT_PHASE === "phase-production-build" ||
  process.env.DATABASE_URL?.includes("stub.invalid") === true;

/** Réunit une lecture réussie de la base avec la mémoire du processus et rend l'ensemble. */
export function memoriserPages(lues: ReadonlyArray<LigneReglage>): LigneReglage[] {
  const memoire = (porteur.apporteursPagesOuvertes ??= new Map());
  for (const l of lues) if (l.key.startsWith(PREFIXE_CLE_PAGE)) memoire.set(l.key, l.value);
  return [...memoire].map(([key, value]) => ({ key, value }));
}

async function lireLignes(): Promise<LigneReglage[]> {
  let lues: LigneReglage[] | null = null;
  try {
    lues = await prisma.setting.findMany({
      where: { key: { startsWith: PREFIXE_CLE_PAGE } },
      select: { key: true, value: true },
    });
  } catch (err) {
    if (!porteur.apporteursPagesOuvertes) throw err;
    console.error("[pages-apporteurs] base illisible, dernière lecture conservée :", err);
  }
  return memoriserPages(lues ?? []);
}

/** La page passe-t-elle SEULE les règles de publication ? Jamais d'exception. */
async function publiable(slug: string, etat: EtatPublication, signaler = true): Promise<boolean> {
  try {
    return (await pagesOuvertes({ ...etat, ouvertes: [slug] })).length === 1;
  } catch (err) {
    if (signaler) console.error(`[pages-apporteurs] page ${slug} ignorée :`, err);
    return false;
  }
}

const datee =
  (dates: ReadonlyMap<string, string>): NonNullable<EtatPublication["lire"]> =>
  async (slug) => {
    const page = await lireContenu(slug);
    const date = dates.get(slug);
    if (!page || !date) return page;
    return { ...page, publieLe: date, misAJour: page.misAJour > date ? page.misAJour : date };
  };

/** L'état public pour les pages de la base données (les quatorze du code y sont toujours). */
export async function etatDepuisPages(
  pages: ReadonlyMap<string, PageEnBase>,
): Promise<EtatPublication> {
  const socle = etatReel();
  const dates = new Map([...pages].map(([slug, p]) => [slug, p.date]));
  const etat: EtatPublication = { ...socle, lire: datee(dates) };
  const ajoutees: string[] = [];
  for (const slug of dates.keys()) if (await publiable(slug, etat)) ajoutees.push(slug);
  return {
    ...etat,
    ouvertes: [...socle.ouvertes, ...ajoutees].filter(
      (s) => !RETIREES.includes(s) && !JAMAIS_OUVERTES.includes(s),
    ),
  };
}

/** Les sujets qui passeraient les règles de publication s'ils étaient ouverts aujourd'hui. */
export async function pagesOuvrables(
  slugs: ReadonlyArray<string>,
  maintenant: Date = new Date(),
): Promise<Set<string>> {
  const jour = maintenant.toISOString().slice(0, 10);
  const ouvrables = new Set<string>();
  const essais = slugs.filter(ouvrableParLaBase);
  const etat: EtatPublication = {
    ...etatReel(),
    lire: datee(new Map(essais.map((s) => [s, jour]))),
  };
  for (const slug of essais) if (await publiable(slug, etat, false)) ouvrables.add(slug);
  return ouvrables;
}

export const etatEffectifPages = cache(async (): Promise<EtatPublication> => {
  if (sansBase()) return etatReel();
  return etatDepuisPages(lirePagesOuvertes(await lireLignes()));
});

/**
 * L'état à servir pour UN sujet. Base illisible : une page que seule la base peut ouvrir lève (réponse passagère,
 * jamais 404) ; les autres (les quatorze du code, une page interdite) sont servies sans la base.
 */
export async function etatPourSujet(slug: string): Promise<EtatPublication> {
  try {
    return await etatEffectifPages();
  } catch (err) {
    if (ouvrableParLaBase(slug)) throw err;
    console.error("[pages-apporteurs] base illisible, pages du code seulement :", err);
    return etatReel();
  }
}
