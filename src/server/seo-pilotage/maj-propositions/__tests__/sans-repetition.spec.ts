/** Mises à jour d'articles : 90 jours de pause après un refus, 28 après une expiration. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { semaineIso } from "../../donnees/agregats";
import {
  articlesEnPauseMaj,
  decider,
  enregistrer,
  lireDeLaSemaine,
  remettreAValider,
  type RedisMaj,
} from "../stockage";
import { tacheProposerMaj } from "../tache";

const JOUR = 86_400_000;
const NOW = new Date("2026-12-28T10:47:00Z"); // lundi
const ilYA = (j: number): Date => new Date(NOW.getTime() - j * JOUR);
const semaineDe = (d: Date): string => semaineIso(d.toISOString().slice(0, 10)).cle;
const ALLUME = { MAJ_ARTICLES_ACTIVE: "true", MAJ_ARTICLES_OPPORTUNITES: "true" };

/** Faux Redis qui OUBLIE une clé après son délai, comme le vrai. */
function fauxRedis() {
  const h = new Map<string, Map<string, string>>();
  const fin = new Map<string, number>();
  let horloge = NOW.getTime();
  const de = (k: string) => {
    if ((fin.get(k) ?? Infinity) <= horloge) {
      h.delete(k);
      fin.delete(k);
    }
    return h.get(k) ?? h.set(k, new Map()).get(k)!;
  };
  const redis: RedisMaj = {
    hsetnx: async (k, f, v) => (de(k).has(f) ? 0 : (de(k).set(f, v), 1)),
    hset: async (k, f, v) => (de(k).set(f, v), 1),
    hget: async (k, f) => de(k).get(f) ?? null,
    hgetall: async (k) => Object.fromEntries(de(k)),
    expire: async (k, s) => (fin.set(k, horloge + s * 1000), 1),
  };
  return { redis, aller: (d: Date) => (horloge = d.getTime()) };
}
const proposition = (slug: string, d: Date) => ({
  slug,
  source: "declin" as const,
  semaine: semaineDe(d),
  etat: "a_valider" as const,
  gainClics: 9,
  motif: "m",
});

describe("articlesEnPauseMaj", () => {
  it.each([
    [89, true],
    [91, false],
  ])("refus d'il y a %i jours, proposé 27 jours plus tôt : %s", async (jours, attendu) => {
    const f = fauxRedis();
    const refus = ilYA(jours);
    const proposee = new Date(refus.getTime() - 27 * JOUR);
    f.aller(proposee);
    await enregistrer(f.redis, proposition("a", proposee));
    f.aller(refus);
    expect(await decider(f.redis, semaineDe(proposee), "a", "rejetee", refus)).toBe("ok");
    f.aller(NOW);
    expect((await articlesEnPauseMaj(f.redis, NOW)).has("a")).toBe(attendu);
  });

  it.each([
    [0, true],
    [27, true],
    [29, false],
  ])("retirée de l'écran (4 semaines) depuis %i jours : %s", async (jours, attendu) => {
    const f = fauxRedis();
    const lundi = new Date("2026-08-31T00:00:00Z");
    f.aller(lundi);
    await enregistrer(f.redis, proposition("a", lundi));
    const quand = new Date(lundi.getTime() + (28 + jours) * JOUR);
    f.aller(quand);
    expect((await articlesEnPauseMaj(f.redis, quand)).has("a")).toBe(attendu);
  });

  it("encore à l'écran : pas proposée une seconde fois ; validée : pas de pause", async () => {
    const { redis } = fauxRedis();
    await enregistrer(redis, proposition("ouverte", ilYA(7)));
    await enregistrer(redis, proposition("validee", ilYA(7)));
    await decider(redis, semaineDe(ilYA(7)), "validee", "validee", ilYA(6));
    expect([...(await articlesEnPauseMaj(redis, NOW))]).toEqual(["ouverte"]);
  });

  it("ancien refus sans date, ou date illisible : compté depuis le lundi de sa semaine", async () => {
    for (const decideeLe of [undefined, "???"]) {
      const { redis } = fauxRedis();
      for (const [slug, j] of [
        ["recent", 84],
        ["vieux", 91],
      ] as const) {
        const p = { ...proposition(slug, ilYA(j)), etat: "rejetee", decideeLe };
        await redis.hset(`seo:maj-propositions:${p.semaine}`, slug, JSON.stringify(p));
      }
      expect([...(await articlesEnPauseMaj(redis, NOW))]).toEqual(["recent"]);
    }
  });

  it("seul un refus porte une date", async () => {
    const { redis } = fauxRedis();
    const s = semaineDe(NOW);
    await enregistrer(redis, proposition("a", NOW));
    await decider(redis, s, "a", "validee", NOW);
    await remettreAValider(redis, s, "a");
    expect((await lireDeLaSemaine(redis, s))[0]).not.toHaveProperty("decideeLe");
  });
});

describe("tâche propositions-maj", () => {
  const LUNDI = new Date("2026-12-28T00:00:00Z");
  const piste = (slug: string, gainClics: number, semaine = LUNDI) => ({
    semaine,
    detecteur: "e",
    cible: `/fr/blog/${slug}`,
    details: { action: "mise_a_jour", gainClics, confiance: 1, motif: "m" },
  });
  const passer = async (redis: RedisMaj, pistes: ReturnType<typeof piste>[]) => {
    const findMany = vi.fn(
      async (a: { where: { semaine?: Date }; take: number; orderBy: object }) =>
        pistes
          .filter((p) => !a.where.semaine || +p.semaine === +a.where.semaine)
          .sort((x, y) => +y.semaine - +x.semaine)
          .slice(0, a.take),
    );
    await tacheProposerMaj({
      prisma: {
        seoOpportunite: { findMany },
        geoPanelReponse: { findMany: vi.fn(async () => []) },
      } as never,
      redis,
      env: ALLUME,
      maintenant: () => NOW,
    });
    return {
      findMany,
      slugs: (await lireDeLaSemaine(redis, semaineDe(NOW))).map((p) => p.slug),
    };
  };

  it("un article refusé cède sa place aux suivants", async () => {
    const { redis } = fauxRedis();
    await enregistrer(redis, proposition("refuse", ilYA(7)));
    await decider(redis, semaineDe(ilYA(7)), "refuse", "rejetee", ilYA(6));
    const { slugs } = await passer(redis, [
      piste("refuse", 99),
      piste("b", 3),
      piste("c", 2),
      piste("d", 1),
      piste("e", 0.5),
    ]);
    expect(slugs).toEqual(["b", "c", "d"]);
  });

  it("dernier calcul seulement, ordre et plafond de lecture inchangés", async () => {
    const { redis } = fauxRedis();
    const { slugs, findMany } = await passer(redis, [
      piste("vieux", 99, new Date("2026-12-21T00:00:00Z")),
      piste("neuf", 1),
    ]);
    expect(slugs).toEqual(["neuf"]);
    expect(findMany.mock.calls.at(-1)![0]).toMatchObject({
      orderBy: { priorite: "desc" },
      take: 200,
    });
  });

  it("aucun calcul en base : rien n'est proposé", async () => {
    const { redis } = fauxRedis();
    expect((await passer(redis, [])).slugs).toEqual([]);
  });
});
