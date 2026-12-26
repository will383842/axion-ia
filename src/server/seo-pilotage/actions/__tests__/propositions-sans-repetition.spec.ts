/** Une page refusée ou expirée n'est pas proposée de nouveau, donc pas repayée, avant la fin de sa pause. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));

import { refuserProposition } from "../appliquer";
import { MS_JOUR } from "../journal";
import { articlesEnPause } from "../proposer";
import { tachePropositions } from "../proposer-tache";

const NOW = new Date("2026-12-28T10:00:00Z");
const ilYA = (jours: number): Date => new Date(NOW.getTime() - jours * MS_JOUR);

interface Ligne {
  cibleType: string;
  cibleId: string;
  champ: string;
  etat: string;
  proposeeLe: Date;
  annuleeLe: Date | null;
}
const ligne = (over: Partial<Ligne> = {}): Ligne => ({
  cibleType: "article",
  cibleId: "art-0",
  champ: "metaDescription",
  etat: "refusee",
  proposeeLe: ilYA(200),
  annuleeLe: null,
  ...over,
});

/** Le strict nécessaire de `where` : égalité, `in`, `gt`, `lte`, `OR`. Tout autre opérateur lève. */
function convient(l: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([cle, w]) => {
    if (cle === "OR") return (w as Record<string, unknown>[]).some((x) => convient(l, x));
    const v = l[cle];
    if (w === null || typeof w !== "object") return v === w;
    return Object.entries(w).every(([op, b]) => {
      if (op === "in") return (b as unknown[]).includes(v);
      if (op !== "gt" && op !== "lte") throw new Error(`opérateur ${op}`);
      if (!(v instanceof Date)) return false;
      return op === "gt" ? v > (b as Date) : v <= (b as Date);
    });
  });
}
const base = (lignes: Ligne[]) => ({
  seoModification: {
    findMany: vi.fn(async (a: { where?: Record<string, unknown> }) =>
      lignes.filter((l) => convient(l as never, a.where ?? {})),
    ),
  },
});
const enPause = async (l: Ligne): Promise<boolean> =>
  (await articlesEnPause(base([l]) as never, ["art-0"], "metaDescription", NOW)).size > 0;

describe("articlesEnPause", () => {
  it.each([
    ["refus daté, 89 jours", ligne({ annuleeLe: ilYA(89) }), true],
    ["refus daté, 91 jours", ligne({ annuleeLe: ilYA(91) }), false],
    ["ancien refus sans date, proposé il y a 89 jours", ligne({ proposeeLe: ilYA(89) }), true],
    ["ancien refus sans date, proposé il y a 91 jours", ligne({ proposeeLe: ilYA(91) }), false],
    // Une proposition expire 14 jours après sa création.
    ["expirée depuis 27 jours", ligne({ etat: "expiree", proposeeLe: ilYA(41) }), true],
    ["expirée depuis 29 jours", ligne({ etat: "expiree", proposeeLe: ilYA(43) }), false],
    ["ouverte, à expirer dans ce passage", ligne({ etat: "proposee", proposeeLe: ilYA(15) }), true],
    ["ouverte, récente (verrou à part)", ligne({ etat: "proposee", proposeeLe: ilYA(5) }), false],
    ["publiée (verrou à part)", ligne({ etat: "appliquee", proposeeLe: ilYA(5) }), false],
    ["annulée (verrou à part)", ligne({ etat: "annulee", annuleeLe: ilYA(5) }), false],
    ["refus d'un autre champ", ligne({ champ: "metaTitle", annuleeLe: ilYA(5) }), false],
    ["refus d'une autre page", ligne({ cibleId: "art-1", annuleeLe: ilYA(5) }), false],
    ["refus d'un autre type", ligne({ cibleType: "plan", annuleeLe: ilYA(5) }), false],
  ])("%s", async (_nom, l, attendu) => {
    expect(await enPause(l)).toBe(attendu);
  });
});

it("un refus note sa date : la pause part du refus, pas de la proposition", async () => {
  const updateMany = vi.fn().mockResolvedValue({ count: 1 });
  await refuserProposition({ seoModification: { updateMany } } as never, "m1", "u1", NOW);
  expect(updateMany.mock.calls[0]![0].data).toEqual({
    etat: "refusee",
    decidePar: "u1",
    annuleeLe: NOW,
  });
});

describe("tâche `propositions`", () => {
  const LUNDI = new Date("2026-12-28T00:00:00Z");
  const AVANT = new Date("2026-12-21T00:00:00Z");
  const piste = (i: number, over: Record<string, unknown> = {}) => ({
    id: `o${i}`,
    semaine: LUNDI,
    detecteur: "a",
    etat: "ouverte",
    cible: `/fr/blog/s${i}`,
    typePage: "article",
    priorite: 100 - i,
    details: { action: "titre_meta", motif: "m" },
    ...over,
  });

  function monter(pistes: ReturnType<typeof piste>[], journal: Ligne[]) {
    const payes: string[] = [];
    const creerPorteur = vi.fn().mockResolvedValue({ jobId: "j", contentType: "blog_article" });
    const lire = vi.fn(
      async (a: { where: Record<string, unknown>; orderBy: object; take: number }) => {
        const { detecteur, ...reste } = a.where as { detecteur?: { not?: string } };
        return pistes
          .filter((p) => !detecteur?.not || p.detecteur !== detecteur.not)
          .filter((p) =>
            Object.entries(reste).every(([k, v]) =>
              v instanceof Date
                ? (p as Record<string, unknown>)[k]?.valueOf() === v.valueOf()
                : (p as Record<string, unknown>)[k] === v,
            ),
          )
          .sort((x, y) =>
            "semaine" in a.orderBy ? +y.semaine - +x.semaine : y.priorite - x.priorite,
          )
          .slice(0, a.take);
      },
    );
    const prisma = {
      contentGenConfig: {
        findUnique: vi.fn().mockResolvedValue({ value: { mode: "proposition" } }),
      },
      seoOpportunite: { findMany: lire },
      articleTranslation: {
        findMany: vi.fn(async (a: { where: { slug: { in: string[] } } }) =>
          a.where.slug.in.map((s) => ({ slug: s, articleId: `art-${s.slice(1)}` })),
        ),
        findFirst: vi
          .fn()
          .mockResolvedValue({ metaTitle: "T", metaDescription: "Avant.", slug: "s" }),
      },
      seoModification: {
        ...base(journal).seoModification,
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({ id: "m" }),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findFirst: vi.fn().mockResolvedValue(null),
      },
    };
    const passer = () =>
      tachePropositions({
        prisma: prisma as never,
        maintenant: () => NOW,
        env: { CONTENT_PILOTAGE_SEO: "true" },
        creerPorteur,
        blogClaudeActif: () => true,
        fabriquerProduireTexte: () => async (o) => {
          payes.push(o.cible);
          return { texte: "Après.", coutUsd: 0 };
        },
        conforme: async () => true,
        disjoncte: async () => false,
      });
    return { passer, payes, creerPorteur, lire };
  }

  it("page refusée : ni appel payant ni porteur de coût", async () => {
    const m = monter([piste(0)], [ligne({ annuleeLe: ilYA(89) })]);
    expect(await m.passer()).toEqual({ issue: "fait" });
    expect(m.payes).toEqual([]);
    expect(m.creerPorteur).not.toHaveBeenCalled();
  });

  it("les pages en pause ne prennent pas les 5 places du passage", async () => {
    const refus = [0, 1, 2, 3, 4].map((i) => ligne({ cibleId: `art-${i}`, annuleeLe: ilYA(10) }));
    const m = monter(
      Array.from({ length: 12 }, (_, i) => piste(i)),
      refus,
    );
    await m.passer();
    expect(m.payes).toEqual([5, 6, 7, 8, 9].map((i) => `/fr/blog/s${i}`));
  });

  it("dernier calcul seulement : une piste d'une semaine passée ne se paie pas", async () => {
    const m = monter([piste(0, { semaine: AVANT }), piste(1)], []);
    await m.passer();
    expect(m.payes).toEqual(["/fr/blog/s1"]);
  });

  it("dernier calcul entièrement traité : la semaine d'avant ne revient pas", async () => {
    const m = monter([piste(0, { semaine: AVANT }), piste(1, { etat: "traitee" })], []);
    await m.passer();
    expect(m.payes).toEqual([]);
  });

  it("aucun calcul en base : rien à faire", async () => {
    const m = monter([], []);
    expect(await m.passer()).toEqual({ issue: "fait" });
    expect(m.payes).toEqual([]);
  });

  it("ordre et plafond de lecture inchangés", async () => {
    const m = monter([piste(0)], []);
    await m.passer();
    expect(m.lire.mock.calls.at(-1)![0]).toMatchObject({
      orderBy: { priorite: "desc" },
      take: 100,
    });
  });
});
