/**
 * Relecture 545, défaut 1 : dans la minute, le second envoi rend le résultat du premier à la MÊME personne
 * et pour le MÊME geste seulement. Vraies actions et vrais modules ; base et Redis en mémoire.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;
const m = vi.hoisted(() => ({
  qui: { id: "ida", email: "ida@exemple.fr", role: "admin" },
  tables: {} as Record<string, Array<Record<string, unknown>>>,
  redis: {
    panne: false as false | "refus" | "muet",
    cles: new Map<string, { v: string; fin: number }>(),
    hashes: new Map<string, Map<string, string>>(),
  },
  enfiler: vi.fn(async (..._a: unknown[]) => undefined),
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: m.qui }) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true, count: 1 }) }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({ revalidateAndPurge: async () => ({}) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(u.split("resultat=")[1]);
  },
}));
vi.mock("@/server/queue/queues", () => ({ majArticlesQueue: { add: m.enfiler } }));
vi.mock("@/lib/redis", () => {
  const { cles, hashes } = m.redis;
  const h = (c: string) => hashes.get(c) ?? hashes.set(c, new Map()).get(c)!;
  // La panne ne touche que les clés simples : les propositions, elles, vivent dans Redis.
  const tenir = async <T>(f: () => T): Promise<T> => {
    if (m.redis.panne === "refus") throw new Error("Connection is closed.");
    if (m.redis.panne === "muet") await new Promise(() => undefined);
    return f();
  };
  return {
    redis: {
      set: (c: string, v: string, _ex: string, s: number) =>
        tenir(() => void cles.set(c, { v, fin: Date.now() + s * 1000 })),
      get: (c: string) =>
        tenir(() => {
          const k = cles.get(c);
          return k && k.fin > Date.now() ? k.v : null;
        }),
      hget: async (c: string, k: string) => h(c).get(k) ?? null,
      hset: async (c: string, k: string, v: string) => void h(c).set(k, v),
    },
  };
});
vi.mock("@/lib/prisma", () => {
  const va = (l: Ligne, where: Ligne = {}): boolean =>
    Object.entries(where).every(([k, w]) => {
      if (w === null || typeof w !== "object") return l[k] === w;
      const { in: dans, gt } = w as { in?: unknown[]; gt?: Date };
      if (dans) return dans.includes(l[k]);
      return gt ? (l[k] as Date) > gt : true;
    });
  const table = (nom: string) => {
    const lignes = () => (m.tables[nom] ??= []);
    const trouver = async (a: { where: Ligne }) => lignes().find((l) => va(l, a.where)) ?? null;
    return {
      findFirst: trouver,
      findUnique: trouver,
      findMany: async (a: { where: Ligne }) => lignes().filter((l) => va(l, a.where)),
      updateMany: async (a: { where: Ligne; data: Ligne }) => {
        const vues = lignes().filter((l) => va(l, a.where));
        // Comme `@updatedAt` : toute écriture date la ligne.
        for (const l of vues) Object.assign(l, a.data, { misAJourLe: new Date() });
        return { count: vues.length };
      },
      upsert: async (a: { where: Ligne; create: Ligne; update: Ligne }) => {
        const l = lignes().find((x) => va(x, a.where));
        if (l) Object.assign(l, a.update);
        else lignes().push({ ...a.create });
      },
    };
  };
  const base: Record<string, unknown> = { $executeRaw: async () => 1 };
  for (const n of [
    "contentGenConfig",
    "seoOpportunite",
    "seoModification",
    "seoRedirection",
    "article",
  ])
    base[n] = table(n);
  base["$transaction"] = async (f: (tx: unknown) => unknown) => f(base);
  return { prisma: base };
});

import { CLE_PLAN_RETRAITS } from "@/lib/seo/plan-retraits";
import { redis as faux } from "@/lib/redis";
import { cleDoubleClic, estSecondEnvoi } from "@/server/seo-pilotage/double-clic";
import { CLE_ESSAI } from "@/server/seo-pilotage/explorees/essai";
import * as C from "../pilotage-corrections-indexation";
import { arreterEssaiExplorees } from "../pilotage-explorees";
import * as M from "../pilotage-maj-articles";

const T = new Date("2026-12-25T10:00:00.000Z");
const plusTard = (ms: number) => vi.setSystemTime(new Date(Date.now() + ms));
const SEMAINE = "2026-W52";
const CHEMIN = "/fr/equipe/prenom-nom";

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
/** Joue un geste au nom de quelqu'un ; rend ce que son écran affiche. */
const dit = async (qui: string, geste: () => Promise<void>): Promise<string> => {
  m.qui = { id: qui, email: `${qui}@exemple.fr`, role: "admin" };
  return geste().then(
    () => "rien",
    (e: Error) => e.message,
  );
};

const correction = form({ correctionId: "c1" });
const article = form({ semaine: SEMAINE, slug: "mon-article" });
const valider = () => C.validerCorrectionIndexation(correction);
const ecarter = () => C.ecarterCorrectionIndexation(correction);
const remettre = () => C.remettreAuPlanIndexation(form({ chemin: CHEMIN }));
const annuler = () => C.annulerRedirectionIndexation(form({ redirectionId: "r1" }));
const arreter = () => arreterEssaiExplorees(new FormData());
const validerMaj = () => M.validerMajArticle(article);
const refuserMaj = () => M.refuserMajArticle(article);

const opportunite = () => m.tables["seoOpportunite"]![0]!;

beforeEach(() => {
  // La date seulement : les courtes attentes du module restent vraies.
  vi.useFakeTimers({ toFake: ["Date"], now: T });
  for (const [k, v] of Object.entries({
    MAJ_ARTICLES_ACTIVE: "true",
    MAJ_ARTICLES_OPPORTUNITES: "true",
    SEO_EXPLOREES_ENABLED: "true",
    SEO_REDIRECTIONS_ENABLED: "false",
  }))
    vi.stubEnv(k, v);
  m.enfiler.mockReset();
  m.redis.panne = false;
  m.redis.cles.clear();
  m.redis.hashes.clear();
  m.redis.hashes.set(
    `seo:maj-propositions:${SEMAINE}`,
    new Map([
      [
        "mon-article",
        JSON.stringify({
          slug: "mon-article",
          semaine: SEMAINE,
          etat: "a_valider",
          source: "declin",
          gainClics: 1,
          motif: "",
        }),
      ],
    ]),
  );
  const essai = {
    version: 1,
    themeId: "t1",
    themeNom: "T",
    demarreLe: new Date(T.getTime() - 864e5).toISOString(),
    demarrePar: "ida",
    articles: [],
  };
  for (const k of Object.keys(m.tables)) m.tables[k] = [];
  Object.assign(m.tables, {
    seoOpportunite: [
      { id: "c1", detecteur: "m", cible: "c1", etat: "ouverte", details: { action: "autre" } },
    ],
    contentGenConfig: [
      { key: CLE_ESSAI, value: { essais: [essai] } },
      {
        key: CLE_PLAN_RETRAITS,
        value: { retraits: [{ chemin: CHEMIN, cible: "c1", plan: "/sitemap.xml" }] },
      },
    ],
    seoModification: [
      {
        id: "k1",
        cibleType: "plan_du_site",
        url: CHEMIN,
        champ: "retrait_du_plan",
        etat: "appliquee",
      },
    ],
    seoRedirection: [{ id: "r1", source: "/fr/blog/a", cible: "/fr/blog/b", etat: "active" }],
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** Geste, ce qu'il affiche, son refus normal. */
const GESTES = [
  ["valider une mise à jour", validerMaj, "maj_validee", "maj_deja_traitee"],
  ["refuser une mise à jour", refuserMaj, "maj_refusee", "maj_deja_traitee"],
  ["valider une correction", valider, "correction_validee", "correction_introuvable"],
  ["écarter une correction", ecarter, "correction_ecartee", "correction_introuvable"],
  ["remettre au plan", remettre, "correction_remise", "correction_introuvable"],
  ["arrêter l'essai", arreter, "o8_arrete", "o8_aucun_essai"],
  ["annuler une redirection", annuler, "redirection_annulee", "redirection_introuvable"],
] as const;

/** Un geste réussi, puis un autre geste sur le même élément. */
const AUTRES = [
  [
    "mise à jour validée, puis « Refuser »",
    validerMaj,
    "maj_validee",
    refuserMaj,
    "maj_deja_traitee",
  ],
  [
    "mise à jour refusée, puis « Valider »",
    refuserMaj,
    "maj_refusee",
    validerMaj,
    "maj_deja_traitee",
  ],
  [
    "correction validée, puis « Écarter »",
    valider,
    "correction_validee",
    ecarter,
    "correction_introuvable",
  ],
  [
    "correction écartée, puis « Valider »",
    ecarter,
    "correction_ecartee",
    valider,
    "correction_introuvable",
  ],
  [
    "remise au plan, puis « Écarter »",
    remettre,
    "correction_remise",
    ecarter,
    "correction_introuvable",
  ],
] as const;

describe.each(GESTES)("%s", (_nom, geste, reussi, refus) => {
  it("même personne dans la minute : son résultat ; après : le refus normal", async () => {
    expect(await dit("ida", geste)).toBe(reussi);
    expect(await dit("ida", geste)).toBe(reussi);
    plusTard(60_000);
    expect(await dit("ida", geste)).toBe(refus);
  });

  it("autre personne dans la minute : le refus normal, et le premier garde son résultat", async () => {
    expect(await dit("ida", geste)).toBe(reussi);
    expect(await dit("bob", geste)).toBe(refus);
    expect(await dit("ida", geste)).toBe(reussi);
  });
});

describe("autre geste, même personne : le refus normal", () => {
  it.each(AUTRES)("%s", async (_nom, geste, reussi, autre, refus) => {
    expect(await dit("ida", geste)).toBe(reussi);
    expect(await dit("ida", autre)).toBe(refus);
  });

  it("arrêter l'essai : l'arrêt de l'essai précédent ne vaut pas pour le suivant", async () => {
    expect(await dit("ida", arreter)).toBe("o8_arrete");
    const ligne = m.tables["contentGenConfig"]!.find((l) => l["key"] === CLE_ESSAI)!;
    const [e] = (ligne["value"] as { essais: Ligne[] }).essais;
    const suivant = { ...e, demarreLe: T.toISOString(), arreteLe: undefined };
    ligne["value"] = { essais: [e, suivant] };
    expect(await dit("bob", arreter)).toBe("o8_arrete");
    expect(await dit("ida", arreter)).toBe("o8_aucun_essai");
  });

  it("annuler une redirection : l'avoir créée ne suffit pas", async () => {
    m.tables["seoRedirection"]![0]!["auteur"] = "ida";
    expect(await dit("bob", annuler)).toBe("redirection_annulee");
    expect(await dit("ida", annuler)).toBe("redirection_introuvable");
  });

  it("valider puis, dans la minute, remise au plan par une autre personne : plus « validée »", async () => {
    expect(await dit("ida", valider)).toBe("correction_validee");
    expect(await dit("bob", remettre)).toBe("correction_remise");
    expect(opportunite()["etat"]).toBe("ecartee");
    expect(await dit("ida", valider)).toBe("correction_introuvable");
  });
});

it("ligne réécrite par le recalcul six jours après : « introuvable », même pour qui l'a validée", async () => {
  expect(await dit("ida", valider)).toBe("correction_validee");
  plusTard(6 * 864e5);
  // `propositions-motifs/tache.ts` réécrit priorité et détails : la ligne paraît toute fraîche.
  Object.assign(opportunite(), { priorite: 2, misAJourLe: new Date() });
  expect(await dit("ida", valider)).toBe("correction_introuvable");
  expect(await dit("bob", valider)).toBe("correction_introuvable");
});

describe("Redis en panne", () => {
  it.each(["refus", "muet"] as const)(
    "%s : chaque geste marche, le second envoi reçoit le refus normal",
    async (panne) => {
      m.redis.panne = panne;
      expect(await dit("ida", valider)).toBe("correction_validee");
      expect(opportunite()["etat"]).toBe("traitee");
      expect(await dit("ida", valider)).toBe("correction_introuvable");
      expect(await dit("ida", remettre)).toBe("correction_remise");
      expect(await dit("ida", remettre)).toBe("correction_introuvable");
      expect(await dit("ida", arreter)).toBe("o8_arrete");
      expect(await dit("ida", arreter)).toBe("o8_aucun_essai");
      expect(await dit("ida", validerMaj)).toBe("maj_validee");
      expect(await dit("ida", validerMaj)).toBe("maj_deja_traitee");
      expect(m.enfiler).toHaveBeenCalledTimes(1);
    },
    15_000,
  );
});

describe("réécriture payante", () => {
  it("un second envoi ne repasse pas par la file", async () => {
    await dit("ida", validerMaj);
    await dit("ida", validerMaj);
    expect(m.enfiler).toHaveBeenCalledTimes(1);
  });

  it("file en panne : l'article reste à valider, et rien n'est noté comme réussi", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.enfiler.mockRejectedValueOnce(new Error("Connection is closed."));
    expect(await dit("ida", validerMaj)).toBe("maj_file_indisponible");
    const [brut] = [...m.redis.hashes.get(`seo:maj-propositions:${SEMAINE}`)!.values()];
    expect(JSON.parse(brut!)).toMatchObject({ etat: "a_valider" });
    expect(m.redis.cles.size).toBe(0);
    expect(await dit("ida", validerMaj)).toBe("maj_validee");
    expect(m.enfiler).toHaveBeenCalledTimes(2);
  });
});

describe("la clé", () => {
  it("expire en une minute et ne porte ni e-mail, ni adresse de page, ni article en clair", async () => {
    for (const geste of [valider, remettre, arreter, validerMaj]) await dit("ida", geste);
    const cles = [...m.redis.cles];
    expect(cles).toHaveLength(4);
    for (const [cle, { v, fin }] of cles) {
      expect(cle).toMatch(/^seo:double-clic:[a-z-]+:[0-9a-f]{32}:ida$/);
      expect(v).toBe("1");
      expect(fin - T.getTime()).toBe(60_000);
    }
  });

  it("envois simultanés : le second attend un instant la clé du premier", async () => {
    const g = { geste: "remettre-au-plan", element: CHEMIN, personne: "ida" } as const;
    const lecture = estSecondEnvoi(faux as never, g);
    setTimeout(() => m.redis.cles.set(cleDoubleClic(g), { v: "1", fin: Date.now() + 60_000 }), 150);
    expect(await lecture).toBe(true);
  });
});
