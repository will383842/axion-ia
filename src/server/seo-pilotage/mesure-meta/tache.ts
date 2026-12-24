/**
 * Tâche `meta-statiques` (lot 23) : transforme chaque entrée du registre en ligne `SeoModification`
 * (`cibleType` "page_statique", origine "seo-meta", état "appliquee"). IDEMPOTENTE : une entrée dont
 * la ligne existe déjà n'est jamais réécrite. Aucune migration, aucun appel réseau.
 * Des nombres seulement dans les journaux.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { hashTexte } from "../actions/journal";
import { cibleIdMeta, lireRegistre, REGISTRE_META, type EntreeMeta } from "./registre";

export const TYPE_PAGE_STATIQUE = "page_statique";
export const ORIGINE_SEO_META = "seo-meta";

export type BaseMetaStatiques = Pick<PrismaClient, "seoModification">;

export interface DepsMetaStatiques {
  readonly prisma: BaseMetaStatiques;
  /** Registre brut (par défaut : le registre versionné). */
  readonly registre?: unknown;
}

export interface IssueMetaStatiques {
  readonly issue: "fait";
  readonly creees: number;
  readonly dejaLa: number;
  readonly ignorees: number;
}

const estDoublon = (err: unknown): boolean =>
  typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2002";

function ligne(e: EntreeMeta) {
  const jour = new Date(`${e.misEnLigneLe}T00:00:00.000Z`);
  return {
    cibleType: TYPE_PAGE_STATIQUE,
    cibleId: cibleIdMeta(e),
    url: e.chemin,
    champ: e.champ,
    avant: { valeur: e.avant },
    apres: { valeur: e.apres },
    hashAvant: hashTexte(e.avant),
    hashApres: hashTexte(e.apres),
    etat: "appliquee",
    origine: ORIGINE_SEO_META,
    raison: `PR #${e.pr}`,
    prNumero: e.pr,
    indicateur: "clics",
    proposeeLe: jour,
    appliqueeLe: jour,
  };
}

export async function tacheMetaStatiques(deps: DepsMetaStatiques): Promise<IssueMetaStatiques> {
  const { entrees, ignorees } = lireRegistre(deps.registre ?? REGISTRE_META);
  let creees = 0;
  let dejaLa = 0;
  if (entrees.length > 0) {
    const existantes = await deps.prisma.seoModification.findMany({
      where: {
        cibleType: TYPE_PAGE_STATIQUE,
        cibleId: { in: entrees.map((e) => cibleIdMeta(e)) },
      },
      select: { cibleId: true },
    });
    const connues = new Set(existantes.map((x) => x.cibleId));
    for (const e of entrees) {
      const id = cibleIdMeta(e);
      if (connues.has(id)) {
        dejaLa += 1;
        continue;
      }
      try {
        await deps.prisma.seoModification.create({ data: ligne(e) });
        connues.add(id);
        creees += 1;
      } catch (err) {
        // Passage concurrent : l'index unique a refusé le doublon, la ligne est donc déjà là.
        if (!estDoublon(err)) throw err;
        dejaLa += 1;
      }
    }
  }
  // eslint-disable-next-line no-console -- des nombres seulement, aucun texte ni chemin
  console.log(
    `[seo-pilotage] meta-statiques : ${creees} créée(s), ${dejaLa} déjà là, ${ignorees} ignorée(s)`,
  );
  return { issue: "fait", creees, dejaLa, ignorees };
}
