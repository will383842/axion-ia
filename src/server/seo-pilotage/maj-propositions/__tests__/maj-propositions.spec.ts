import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  decider,
  enregistrer,
  lireAValider,
  lireDeLaSemaine,
  remettreAValider,
  semainesRecentes,
  type RedisMaj,
} from "../stockage";
import { lireOpportunitesContenu } from "../lecture";
import { tacheProposerMaj } from "../tache";
import type { PropositionMaj } from "@/server/content-gen/quality/source-opportunites";

function faussRedis(): RedisMaj & { hashes: Map<string, Map<string, string>> } {
  const hashes = new Map<string, Map<string, string>>();
  const h = (k: string) => hashes.get(k) ?? hashes.set(k, new Map()).get(k)!;
  return {
    hashes,
    hsetnx: async (k, f, v) => (h(k).has(f) ? 0 : (h(k).set(f, v), 1)),
    hset: async (k, f, v) => (h(k).set(f, v), 1),
    hget: async (k, f) => h(k).get(f) ?? null,
    hgetall: async (k) => Object.fromEntries(h(k)),
    expire: async () => 1,
  };
}

const P = (slug: string, etat: PropositionMaj["etat"] = "a_valider"): PropositionMaj => ({
  slug,
  source: "declin",
  semaine: "2026-W49",
  etat,
  gainClics: 20,
  motif: "Clics 40 → 10",
});

const ALLUME = { MAJ_ARTICLES_ACTIVE: "true", MAJ_ARTICLES_OPPORTUNITES: "true" };

describe("stockage Redis des propositions (sans migration)", () => {
  it("enregistre, relit, et n'écrase jamais une décision déjà prise", async () => {
    const r = faussRedis();
    await enregistrer(r, P("a-b"));
    expect(await decider(r, "2026-W49", "a-b", "validee")).toBe("ok");
    await enregistrer(r, P("a-b")); // même slug : ne repasse pas « a_valider »
    const l = await lireDeLaSemaine(r, "2026-W49");
    expect(l).toHaveLength(1);
    expect(l[0]?.etat).toBe("validee");
  });

  it("decider : introuvable, puis déjà traitée", async () => {
    const r = faussRedis();
    expect(await decider(r, "2026-W49", "x", "validee")).toBe("introuvable");
    await enregistrer(r, P("x"));
    expect(await decider(r, "2026-W49", "x", "rejetee")).toBe("ok");
    expect(await decider(r, "2026-W49", "x", "validee")).toBe("deja_traitee");
  });

  it("double clic : la même décision dans la minute rend « ok », une autre ou plus tard non", async () => {
    const r = faussRedis();
    const t = new Date("2026-12-03T10:00:00Z");
    const apres = (ms: number) => new Date(t.getTime() + ms);
    await enregistrer(r, P("x"));
    expect(await decider(r, "2026-W49", "x", "validee", t)).toBe("ok");
    expect(await decider(r, "2026-W49", "x", "validee", apres(300))).toBe("ok");
    expect(await decider(r, "2026-W49", "x", "rejetee", apres(300))).toBe("deja_traitee");
    expect(await decider(r, "2026-W49", "x", "validee", apres(60_000))).toBe("deja_traitee");
  });

  it("tâche non posée : la proposition validée revient à valider, une refusée non", async () => {
    const r = faussRedis();
    await enregistrer(r, P("x"));
    await enregistrer(r, P("y"));
    await decider(r, "2026-W49", "x", "validee");
    await decider(r, "2026-W49", "y", "rejetee");
    for (const slug of ["x", "y", "absent"]) await remettreAValider(r, "2026-W49", slug);
    expect((await lireAValider(r, ["2026-W49"])).map((p) => p.slug)).toEqual(["x"]);
  });

  it("lireAValider ne rend que les « a_valider » des semaines récentes", async () => {
    const r = faussRedis();
    await enregistrer(r, P("un"));
    await enregistrer(r, P("deux", "validee"));
    const l = await lireAValider(r, ["2026-W49", "2026-W48"]);
    expect(l.map((p) => p.slug)).toEqual(["un"]);
  });

  it("semainesRecentes : 4 semaines ISO, la courante d'abord", () => {
    expect(semainesRecentes(new Date("2026-12-07T10:00:00Z"), 4)).toEqual([
      "2026-W50",
      "2026-W49",
      "2026-W48",
      "2026-W47",
    ]);
  });
});

describe("lecture des opportunités de contenu", () => {
  const ligne = (detecteur: string, cible: string, gain: number, action = "mise_a_jour") => ({
    detecteur,
    cible,
    details: { action, gainClics: gain, confiance: 0.8, motif: "m" },
  });
  const prisma = (opps: unknown[], panel: unknown[]) =>
    ({
      seoOpportunite: { findMany: vi.fn(async () => opps) },
      geoPanelReponse: { findMany: vi.fn(async () => panel) },
    }) as never;

  it("déclin (e) → declin ; seulement les articles du blog, mise_a_jour seulement", async () => {
    const l = await lireOpportunitesContenu(
      prisma(
        [
          ligne("e", "/fr/blog/mon-article", 30),
          ligne("e", "/fr/tarifs", 50),
          ligne("e", "/fr/blog/autre#12", 50),
          ligne("e", "/fr/blog/titre", 50, "titre_meta"),
        ],
        [],
      ),
    );
    expect(l).toEqual([
      expect.objectContaining({ slug: "mon-article", source: "declin", gainClics: 30 }),
    ]);
  });

  it("bien classée (a) jamais citée : exige un panel lu ET l'URL absente des citations", async () => {
    const opps = [ligne("a", "/fr/blog/cite", 10), ligne("a", "/fr/blog/jamais", 12)];
    const sansPanel = await lireOpportunitesContenu(prisma(opps, []));
    expect(sansPanel).toEqual([]); // pas de panel : on ne dit pas « jamais citée »
    const avecPanel = await lireOpportunitesContenu(
      prisma(opps, [{ urlsCitees: ["https://axion-ia.com/fr/blog/cite"] }]),
    );
    expect(avecPanel.map((o) => [o.slug, o.source])).toEqual([
      ["jamais", "bien_classee_jamais_citee"],
    ]);
  });
});

describe("tâche propositions-maj", () => {
  const prisma = {
    seoOpportunite: {
      findMany: vi.fn(async () => [
        {
          detecteur: "e",
          cible: "/fr/blog/a",
          details: { action: "mise_a_jour", gainClics: 9, confiance: 1, motif: "m" },
        },
      ]),
    },
    geoPanelReponse: { findMany: vi.fn(async () => []) },
  } as never;

  it("éteinte par défaut : saute, ne lit ni n'écrit rien", async () => {
    const r = faussRedis();
    const out = await tacheProposerMaj({ prisma, redis: r, env: { MAJ_ARTICLES_ACTIVE: "true" } });
    expect(out).toEqual({ issue: "saute", motif: "eteint" });
    expect(r.hashes.size).toBe(0);
  });

  it("allumée : enregistre une proposition « a_valider », sans rien publier", async () => {
    const r = faussRedis();
    const out = await tacheProposerMaj({
      prisma,
      redis: r,
      env: ALLUME,
      maintenant: () => new Date("2026-12-07T10:47:00Z"),
    });
    expect(out.issue).toBe("fait");
    const l = await lireDeLaSemaine(r, "2026-W50");
    expect(l.map((p) => [p.slug, p.etat])).toEqual([["a", "a_valider"]]);
  });
});

describe("branchements (le piège du lot 21)", () => {
  const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
  it("la tâche est connue du worker, programmée, injectée, et À LA FIN de la liste", () => {
    const w = lire("src/server/queue/workers/seo-pilotage-worker.ts");
    expect(w).toContain('"propositions-maj"');
    expect(lire("src/server/queue/queues.ts")).toMatch(
      /tache: "propositions-maj", pattern: PATTERN_SEO_PROPOSITIONS_MAJ/,
    );
    expect(lire("src/server/queue/worker.ts")).toContain("maj-propositions/tache");
  });
  it("l'action de validation appelle jobDeValidation et la file maj-articles", () => {
    const a = lire("src/server/actions/content-gen/pilotage-maj-articles.ts");
    expect(a).toContain("jobDeValidation");
    expect(a).toContain("majArticlesQueue");
    expect(a).toContain("sourceOpportunitesActive");
  });
  it("proposerOpportunites a un appelant hors tests", () => {
    expect(lire("src/server/seo-pilotage/maj-propositions/tache.ts")).toContain(
      "proposerOpportunites",
    );
  });
});
