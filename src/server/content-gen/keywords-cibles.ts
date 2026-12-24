/**
 * SUJ-S1 : remplit `url_cible`, `priorite` et `cible` des mots-clés depuis le vivier en fichiers.
 *
 * Bornée (`limite` écritures par passage) et rejouable : ne complète que les champs vides, donc un
 * second passage n'écrit rien. Un mot-clé absent du vivier (campagne) reste vide : « indisponible ».
 * Ne touche jamais `usage_count` ni `last_used_at`.
 */
import type { PrismaClient } from "../../../prisma/generated/client";
import { ALL_KEYWORD_SEEDS } from "@/content/keywords/master";
import type { KeywordSeed } from "@/content/keywords/types";

export const LIMITE_PAR_PASSAGE = 5000;
const LOT_LECTURE = 200;

type SeedCible = Pick<KeywordSeed, "keyword" | "urlCible" | "priorite" | "cible">;

export function ciblesActives(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SUJETS_CIBLES_ENABLED"] === "true";
}

export async function remplirCiblesMotsCles(
  prisma: Pick<PrismaClient, "keyword">,
  options: { readonly seeds?: ReadonlyArray<SeedCible>; readonly limite?: number } = {},
): Promise<{ readonly ecrites: number; readonly resteAFaire: boolean }> {
  const limite = options.limite ?? LIMITE_PAR_PASSAGE;
  const parTerme = new Map((options.seeds ?? ALL_KEYWORD_SEEDS).map((s) => [s.keyword, s]));
  const termes = [...parTerme.keys()];
  let ecrites = 0;
  for (let i = 0; i < termes.length; i += LOT_LECTURE) {
    const lignes = await prisma.keyword.findMany({
      where: {
        term: { in: termes.slice(i, i + LOT_LECTURE) },
        OR: [{ urlCible: null }, { priorite: null }, { cible: null }],
      },
      select: { id: true, term: true, urlCible: true, priorite: true, cible: true },
    });
    for (const l of lignes) {
      const seed = parTerme.get(l.term);
      if (!seed) continue;
      if (ecrites >= limite) return { ecrites, resteAFaire: true };
      await prisma.keyword.update({
        where: { id: l.id },
        data: {
          urlCible: l.urlCible ?? seed.urlCible,
          priorite: l.priorite ?? seed.priorite,
          cible: l.cible ?? seed.cible,
        },
        select: { id: true },
      });
      ecrites++;
    }
  }
  return { ecrites, resteAFaire: false };
}

/** Passage lancé au démarrage du worker. N'échoue jamais, ne journalise que des nombres. */
export async function remplirCiblesAuDemarrage(): Promise<void> {
  if (!ciblesActives()) return;
  try {
    const { prisma } = await import("@/lib/prisma");
    const r = await remplirCiblesMotsCles(prisma);
    console.warn(
      `[worker] mots-cles cibles : ${r.ecrites} ligne(s) remplie(s)${r.resteAFaire ? ", suite au prochain démarrage" : ""}`,
    );
  } catch {
    console.warn("[worker] mots-cles cibles : remplissage indisponible (colonnes ou base)");
  }
}
