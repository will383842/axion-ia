/**
 * État PUBLIC effectif : plancher du code + ouvertures écrites en base. SERVEUR SEULEMENT.
 *
 * La dernière lecture réussie est gardée en mémoire du processus et toujours réunie avec la suivante : une panne ou
 * une base restaurée ne referme aucune page déjà vue ouverte. Base en panne sans aucune lecture réussie : on LÈVE
 * (la page répond une erreur passagère, jamais 404).
 */
import "server-only";

import { cache } from "react";

import { prisma } from "@/lib/prisma";

import { casConcretsAllumes } from "./cle";
import { PREFIXE_CLE_VAGUE, fusionner, type LigneReglage } from "./ouverture-etat";
import type { EtatPublication } from "./publication";
import { VAGUES } from "./vagues-config";

/** Sur `globalThis` : Next peut charger ce module plusieurs fois dans un même processus. */
const porteur = globalThis as unknown as { casConcretsOuvertures?: Map<string, unknown> };

/** Pour les tests. */
export function oublierOuvertures(): void {
  delete porteur.casConcretsOuvertures;
}

/** Construction du site, ou base bouchon (`stub.invalid`) : le plancher. */
const sansBase = (): boolean =>
  process.env.NEXT_PHASE === "phase-production-build" ||
  process.env.DATABASE_URL?.includes("stub.invalid") === true;

const plancher = (): EtatPublication => ({ allume: casConcretsAllumes(), vagues: VAGUES });

async function lireLignes(): Promise<LigneReglage[]> {
  let lues: LigneReglage[] | null = null;
  try {
    lues = await prisma.setting.findMany({
      where: { key: { startsWith: PREFIXE_CLE_VAGUE } },
      select: { key: true, value: true },
    });
  } catch (err) {
    if (!porteur.casConcretsOuvertures) throw err;
    console.error("[cas-concrets] base illisible, dernière lecture conservée :", err);
  }
  return memoriser(lues ?? []);
}

/** Réunit une lecture réussie de la base avec la mémoire du processus et rend l'ensemble. */
export function memoriser(lues: ReadonlyArray<LigneReglage>): LigneReglage[] {
  const memoire = (porteur.casConcretsOuvertures ??= new Map());
  for (const l of lues) memoire.set(l.key, l.value);
  return [...memoire].map(([key, value]) => ({ key, value }));
}

export const etatEffectif = cache(async (): Promise<EtatPublication> => {
  const base = plancher();
  if (!base.allume || sansBase()) return base;
  return { allume: base.allume, vagues: fusionner(VAGUES, await lireLignes()) };
});

/** Pour les fichiers llms et l'index des plans : une panne sans mémoire ne doit pas les faire tomber. */
export async function etatEffectifOuPlancher(): Promise<EtatPublication> {
  try {
    return await etatEffectif();
  } catch (err) {
    console.error("[cas-concrets] base illisible, plancher du code :", err);
    return plancher();
  }
}
