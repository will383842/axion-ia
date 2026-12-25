import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { filtrerEntreesRetirees, retraitsConfirmes } from "@/lib/seo/plan-retraits";
import {
  remettreAuPlan,
  tacheCorrectionsAuto,
  PLAFOND_JOUR,
  type DepsCorrectionsAuto,
} from "../tache";

const MAINTENANT = new Date("2026-12-23T10:00:00.000Z");
const ENV = { SEO_CORRECTIONS_AUTO_ENABLED: "true", CONTENT_PILOTAGE_SEO: "true" };
const URL_DE = (c: string) => `https://axion-ia.com${c}`;

const lundi = new Date("2026-12-21T00:00:00.000Z");

/** Famille d'un écart du contrôle, telle qu'un contrôle précédent l'aurait gardée. */
const famille = (e: { motif: string; detail?: string }): string | null =>
  e.motif === "statut_non_200" && ["404", "410"].includes(e.detail ?? "")
    ? "introuvable_404"
    : e.motif === "redirection" && ["301", "308"].includes(e.detail ?? "")
      ? "redirection"
      : e.motif.startsWith("noindex")
        ? "noindex"
        : null;

interface Opp {
  semaine: Date;
  cible: string;
  etat: string;
  creeLe: Date;
  details: Record<string, unknown>;
}
const opp = (chemin: string, plus: Partial<Opp> = {}, motif = "introuvable_404"): Opp => ({
  cible: `retirer_du_plan:${chemin}`,
  etat: "ouverte",
  semaine: lundi,
  creeLe: new Date("2026-12-21T10:00:00.000Z"),
  details: { action: "retirer_du_plan", motif, chemin, decision: false },
  ...plus,
});

function faux(o: {
  opps: Opp[];
  ecarts?: Array<{ url: string; motif: string; detail?: string; sousPlan?: string }>;
  clics?: string[];
  killSwitch?: boolean;
  leJour?: string;
  mode?: string;
  /** Contrôle terminé de la veille : par défaut, les mêmes écarts qu'aujourd'hui. */
  veille?: Record<string, string> | null;
  historique?: number[];
  /** Faux : aucun jour récent de clics en base (relevé Google éteint ou en panne). */
  clicsConnus?: boolean;
}) {
  const ecarts =
    o.ecarts ??
    o.opps.map((p) => ({
      url: URL_DE(String(p.details["chemin"])),
      motif: "statut_non_200",
      detail: "404",
      sousPlan: "/sitemap/pages.xml",
    }));
  const veille =
    o.veille === undefined
      ? Object.fromEntries(
          ecarts.flatMap((e) => {
            const f = famille(e);
            return f ? [[new URL(e.url).pathname, f]] : [];
          }),
        )
      : o.veille;
  const config = new Map<string, unknown>([
    [
      "seo:coherence-plan",
      {
        termine: true,
        leJour: o.leJour ?? "2026-12-23",
        ecarts,
        historique: (o.historique ?? []).map((n, i) => ({
          leJour: `2026-12-${10 + i}`,
          ecarts: n,
          incomplet: false,
        })),
      },
    ],
    ["pilotage_seo", { mode: o.mode ?? "auto_borne" }],
    ["kill_switch", { active: o.killSwitch === true }],
  ]);
  if (veille)
    config.set("seo:plan-retraits-lecture", {
      lectures: [{ leJour: "2026-12-22", casses: veille, total: ecarts.length }],
    });
  const journal: Array<Record<string, unknown>> = [];
  const verrous: unknown[] = [];
  const base = {
    $executeRaw: async (...a: unknown[]) => {
      verrous.push(a);
      return 1;
    },
    contentGenConfig: {
      findUnique: async (a: { where: { key: string } }) =>
        config.has(a.where.key) ? { value: config.get(a.where.key) } : null,
      upsert: async (a: { where: { key: string }; create: { value: unknown } }) => {
        config.set(a.where.key, a.create.value);
      },
    },
    seoOpportunite: {
      findMany: async () => o.opps,
      count: async (a: { where: { cible: string } }) =>
        o.opps.filter((p) => p.cible === a.where.cible && p.etat === "ecartee").length,
      updateMany: async (a: { where: { cible: string }; data: { etat: string } }) => {
        const l = o.opps.filter((p) => p.cible === a.where.cible);
        for (const p of l) p.etat = a.data.etat;
        return { count: l.length };
      },
    },
    seoModification: {
      count: async () => journal.filter((j) => j["etat"] === "appliquee").length,
      create: async (a: { data: Record<string, unknown> }) => {
        journal.push({ ...a.data });
      },
      findFirst: async (a: {
        where: { url: string; annulePar: string; annuleeLe: { gt: Date } };
      }) =>
        journal.find(
          (j) =>
            j["url"] === a.where.url &&
            j["etat"] === "annulee" &&
            j["annulePar"] === a.where.annulePar &&
            (j["annuleeLe"] as Date) > a.where.annuleeLe.gt,
        ) ?? null,
      updateMany: async (a: { where: { url: string }; data: Record<string, unknown> }) => {
        for (const j of journal) if (j["url"] === a.where.url) Object.assign(j, a.data);
        return { count: 1 };
      },
    },
    gscPageJour: {
      findMany: async () => (o.clics ?? []).map((chemin) => ({ chemin })),
      findFirst: async () => (o.clicsConnus === false ? null : { id: 1 }),
    },
  };
  const prisma = { ...base, $transaction: async (f: (tx: unknown) => unknown) => f(base) };
  return {
    prisma: prisma as unknown as DepsCorrectionsAuto["prisma"],
    config,
    journal,
    verrous,
  };
}
const retires = (c: Map<string, unknown>) =>
  ((c.get("seo:plan-retraits") as { retraits?: Array<{ chemin: string }> })?.retraits ?? []).map(
    (r) => r.chemin,
  );
/** Réponse simulée d'une adresse retirée au recontrôle (défaut : toujours 404). */
const reponse =
  (statut: number) =>
  async (u: string | URL | Request): Promise<Response> =>
    new Response(statut === 200 ? `<link rel="canonical" href="${String(u)}">` : null, {
      status: statut,
      headers: { "content-type": "text/html" },
    });
const lancer = (
  f: ReturnType<typeof faux>,
  env: Record<string, string> = ENV,
  plus: Partial<DepsCorrectionsAuto> = {},
) =>
  tacheCorrectionsAuto({
    prisma: f.prisma,
    maintenant: () => MAINTENANT,
    env,
    disjoncte: async () => false,
    fetchImpl: reponse(404) as typeof fetch,
    revalider: async () => {},
    ...plus,
  });

describe("corrections automatiques (K10-auto) : retrait du plan", () => {
  it("éteint : saute sans rien lire ni écrire", async () => {
    const f = faux({ opps: [opp("/fr/blog/a")] });
    expect(await lancer(f, {})).toEqual({ issue: "saute", motif: "eteint" });
    expect(f.journal).toHaveLength(0);
  });

  it("retire une adresse cassée confirmée par deux lectures, et la journalise", async () => {
    const f = faux({ opps: [opp("/fr/blog/a")] });
    expect(await lancer(f)).toMatchObject({ issue: "fait", retirees: 1 });
    expect(retires(f.config)).toEqual(["/fr/blog/a"]);
    expect(f.journal[0]).toMatchObject({ decidePar: "k10_auto", etat: "appliquee" });
  });

  it("refuse : clics, trop récente, sans écart au contrôle du plan, motif de jugement, accueil", async () => {
    const f = faux({
      opps: [
        opp("/fr/blog/clics"),
        opp("/fr/blog/neuve", { creeLe: MAINTENANT }),
        opp("/fr/blog/saine"),
        opp("/fr/blog/mince", {}, "explore_non_indexe"),
        opp("/fr"),
      ],
      ecarts: ["/fr/blog/clics", "/fr/blog/neuve", "/fr/blog/mince", "/fr"].map((c) => ({
        url: URL_DE(c),
        motif: "statut_non_200",
      })),
      clics: ["/fr/blog/clics"],
    });
    expect(await lancer(f)).toMatchObject({ retirees: 0 });
  });

  it("contrôle du plan périmé ou arrêt d'urgence : aucun retrait", async () => {
    const vieux = faux({ opps: [opp("/fr/blog/a")], leJour: "2026-12-10" });
    expect(await lancer(vieux)).toMatchObject({ retirees: 0 });
    const stop = faux({ opps: [opp("/fr/blog/a")], killSwitch: true });
    expect(await lancer(stop)).toMatchObject({ retirees: 0 });
  });

  it("plafond par jour", async () => {
    const f = faux({ opps: Array.from({ length: 12 }, (_, i) => opp(`/fr/blog/p${i}`)) });
    await lancer(f);
    expect(retires(f.config)).toHaveLength(PLAFOND_JOUR);
    await lancer(f);
    expect(retires(f.config)).toHaveLength(PLAFOND_JOUR);
  });

  it("retour arrière : « Écarter » la proposition remet l'adresse au plan", async () => {
    const o = opp("/fr/blog/a");
    const f = faux({ opps: [o] });
    await lancer(f);
    o.etat = "ecartee";
    expect(await lancer(f)).toMatchObject({ retirees: 0, remises: 1 });
    expect(retires(f.config)).toEqual([]);
    expect(f.journal[0]).toMatchObject({ etat: "annulee" });
  });

  it("plan du site : retire seulement les adresses listées", () => {
    const e = [{ url: URL_DE("/fr/blog/a") }, { url: URL_DE("/fr/blog/b") }];
    expect(filtrerEntreesRetirees(e, new Set(["/fr/blog/a"]))).toEqual([e[1]]);
    expect(filtrerEntreesRetirees(e, new Set())).toEqual(e);
  });
});

describe("K10-auto : ce qui ne confirme pas un retrait (relecture 381)", () => {
  const avec = (ecart: { motif: string; detail?: string; sousPlan: string }) =>
    faux({ opps: [opp("/fr/a")], ecarts: [{ url: URL_DE("/fr/a"), ...ecart }] });

  it.each(["500", "503", "429", "403"])("statut %s : pas une adresse cassée", async (detail) => {
    const f = avec({ motif: "statut_non_200", detail, sousPlan: "/sitemap/pages.xml" });
    await lancer(f);
    expect(retires(f.config)).toEqual([]);
  });

  it("410 confirme", async () => {
    const f = avec({ motif: "statut_non_200", detail: "410", sousPlan: "/sitemap/pages.xml" });
    await lancer(f);
    expect(retires(f.config)).toEqual(["/fr/a"]);
  });

  it.each(["/sitemap-news.xml", "/sitemap-knowledge.xml", "/sitemaps/equipe.xml"])(
    "plan %s non filtré par app/sitemap.ts : aucun retrait annoncé",
    async (sousPlan) => {
      const f = avec({ motif: "redirection", detail: "301", sousPlan });
      await lancer(f);
      expect(retires(f.config)).toEqual([]);
      expect(f.journal).toEqual([]);
    },
  );

  it.each(["/sitemap-blog.xml", "/sitemap-presse.xml"])("plan %s filtré : retrait", async (sp) => {
    const f = faux({
      opps: [opp("/fr/a", {}, "redirection")],
      ecarts: [{ url: URL_DE("/fr/a"), motif: "redirection", detail: "301", sousPlan: sp }],
    });
    await lancer(f, ENV, { fetchImpl: reponse(301) as typeof fetch });
    expect(retires(f.config)).toEqual(["/fr/a"]);
  });
});

const jours = (n: number) => () => new Date(MAINTENANT.getTime() + n * 864e5);
const rouge = (opps: Opp[], plus: Partial<Parameters<typeof faux>[0]> = {}) =>
  faux({ opps, ...plus });
const ecart = (motif: string, detail: string) => [
  { url: URL_DE("/fr/a"), motif, detail, sousPlan: "/sitemap/pages.xml" },
];

describe("K10-auto : audit de sécurité (K1) une page saine n'est pas retirée", () => {
  it.each(["302", "303", "307"])("redirection temporaire %s : aucun retrait", async (d) => {
    const f = rouge([opp("/fr/a", {}, "redirection")], {
      ecarts: ecart("redirection", d),
      veille: { "/fr/a": "redirection" },
    });
    expect(await lancer(f)).toMatchObject({ retirees: 0 });
  });

  it("motif différent entre la proposition et le contrôle : aucun retrait", async () => {
    const f = rouge([opp("/fr/a", {}, "redirection")]);
    expect(await lancer(f)).toMatchObject({ retirees: 0 });
  });

  it("proposition d'une semaine ancienne : aucun retrait", async () => {
    const vieille = opp("/fr/a", { semaine: new Date("2026-12-07T00:00:00Z") });
    expect(await lancer(rouge([vieille]))).toMatchObject({ retirees: 0 });
    const depassee = opp("/fr/a", { semaine: new Date("2026-12-14T00:00:00Z") });
    expect(await lancer(rouge([depassee, opp("/fr/b")]))).toMatchObject({ retirees: 1 });
  });

  it("un seul contrôle terminé (panne d'un jour) : aucun retrait, la lecture est gardée", async () => {
    const f = rouge([opp("/fr/a")], { veille: null });
    expect(await lancer(f)).toMatchObject({ retirees: 0 });
    expect(f.config.get("seo:plan-retraits-lecture")).toMatchObject({
      lectures: [{ leJour: "2026-12-23", casses: { "/fr/a": "introuvable_404" } }],
    });
    // Relancée le même jour : toujours un seul jour.
    expect(await lancer(f)).toMatchObject({ retirees: 0 });
  });

  it("le nombre d'écarts bondit : aucun retrait", async () => {
    const opps = Array.from({ length: 40 }, (_, i) => opp(`/fr/p${i}`));
    const f = rouge(opps, { historique: [2, 3, 2] });
    expect(await lancer(f)).toMatchObject({ retirees: 0 });
  });

  const retiree = async () => {
    const f = rouge([opp("/fr/a")]);
    await lancer(f);
    expect(retires(f.config)).toEqual(["/fr/a"]);
    return f;
  };

  it("adresse retirée saine deux jours de suite : remise au plan et journalisée", async () => {
    const f = await retiree();
    const sain = { fetchImpl: reponse(200) as typeof fetch };
    expect(await lancer(f, ENV, { ...sain, maintenant: jours(1) })).toMatchObject({ remises: 0 });
    expect(await lancer(f, ENV, { ...sain, maintenant: jours(1) })).toMatchObject({ remises: 0 });
    expect(await lancer(f, ENV, { ...sain, maintenant: jours(2) })).toMatchObject({ remises: 1 });
    expect(retires(f.config)).toEqual([]);
    expect(f.journal[0]).toMatchObject({ etat: "annulee", annulePar: "k10_auto" });
  });

  it("une panne entre deux lectures saines repart de zéro", async () => {
    const f = await retiree();
    const sain = { fetchImpl: reponse(200) as typeof fetch };
    await lancer(f, ENV, { ...sain, maintenant: jours(1) });
    await lancer(f, ENV, { fetchImpl: reponse(503) as typeof fetch, maintenant: jours(2) });
    await lancer(f, ENV, { ...sain, maintenant: jours(3) });
    expect(retires(f.config)).toEqual(["/fr/a"]);
  });
});

describe("K10-auto : relecture 426", () => {
  it("adresse réparée depuis le contrôle de la nuit : aucun retrait", async () => {
    const f = rouge([opp("/fr/a")]);
    const plus = { fetchImpl: reponse(200) as typeof fetch };
    expect(await lancer(f, ENV, plus)).toMatchObject({ retirees: 0 });
    expect(f.journal).toEqual([]);
  });

  it("clics inconnus (aucun jour récent en base) : aucun retrait", async () => {
    const f = rouge([opp("/fr/a")], { clicsConnus: false });
    expect(await lancer(f)).toMatchObject({ retirees: 0 });
  });

  it("l'écart d'une adresse à paramètres ne condamne pas la page sans paramètre", async () => {
    const f = rouge([opp("/fr/a")], {
      ecarts: [{ ...ecart("statut_non_200", "404")[0]!, url: URL_DE("/fr/a?page=9") }],
    });
    expect(await lancer(f)).toMatchObject({ retirees: 0 });
  });

  it("retrait périmé qui ne se reconfirme plus : sorti de la liste et journalisé", async () => {
    const f = rouge([opp("/fr/a")]);
    await lancer(f);
    // La panne a changé de nature (404 puis 503) : ni saine, ni reconfirmée.
    const plus = { fetchImpl: reponse(503) as typeof fetch };
    await lancer(f, ENV, { ...plus, maintenant: jours(2) });
    expect(retires(f.config)).toEqual(["/fr/a"]);
    expect(await lancer(f, ENV, { ...plus, maintenant: jours(4) })).toMatchObject({ remises: 1 });
    expect(retires(f.config)).toEqual([]);
    expect(f.journal[0]).toMatchObject({ etat: "annulee", annulePar: "k10_auto" });
  });
});

describe("K10-auto : disjoncteur, mode, verrou, plans (K3 à K6)", () => {
  it("disjoncteur déclenché : aucun retrait", async () => {
    const f = rouge([opp("/fr/a")]);
    expect(await lancer(f, ENV, { disjoncte: async () => true })).toMatchObject({ retirees: 0 });
  });

  it("disjoncteur réel par défaut : un doute arrête", async () => {
    const f = rouge([opp("/fr/a")]);
    expect(await lancer(f, ENV, { disjoncte: undefined })).toMatchObject({ retirees: 0 });
  });

  it.each(["observation", "proposition"])("mode %s : aucun retrait", async (mode) => {
    expect(await lancer(rouge([opp("/fr/a")], { mode }))).toMatchObject({ retirees: 0 });
  });

  it("écrit sous verrou consultatif et revalide le plan touché", async () => {
    const f = rouge([opp("/fr/a")]);
    const vus: string[][] = [];
    await lancer(f, ENV, { revalider: async (p) => void vus.push([...p]) });
    expect(f.verrous.length).toBeGreaterThan(0);
    expect(vus).toEqual([["/sitemap/pages.xml"]]);
  });

  it("au rallumage, un retrait non reconfirmé est ignoré par le plan", () => {
    const r = [
      { chemin: "/fr/vieux", cible: "x", le: "2026-11-01T00:00:00Z" },
      {
        chemin: "/fr/frais",
        cible: "y",
        le: "2026-11-01T00:00:00Z",
        confirmeLe: "2026-12-22T10:00:00Z",
      },
    ];
    expect(retraitsConfirmes(r, MAINTENANT).map((x) => x.chemin)).toEqual(["/fr/frais"]);
  });
});

describe("K10-auto : « Remettre au plan » (K2)", () => {
  it("remet même une proposition validée, et elle ne sera plus retirée", async () => {
    const o = opp("/fr/a");
    const f = faux({ opps: [o] });
    await lancer(f);
    o.etat = "traitee";
    expect(await remettreAuPlan(f.prisma, "/fr/a", MAINTENANT)).toBe("/sitemap/pages.xml");
    expect(retires(f.config)).toEqual([]);
    expect(o.etat).toBe("ecartee");
    expect(f.journal[0]).toMatchObject({ etat: "annulee", annulePar: "ecran" });
    // Double clic : même résultat ; une minute après, il n'y a plus rien à remettre.
    expect(await remettreAuPlan(f.prisma, "/fr/a", MAINTENANT)).toBe("/sitemap.xml");
    const plusTard = new Date(MAINTENANT.getTime() + 60_000);
    expect(await remettreAuPlan(f.prisma, "/fr/a", plusTard)).toBeNull();
  });
});

describe("K10-auto : un échec ne fait pas échouer la mesure (K7)", () => {
  it("worker.ts : l'appel est entouré d'un try/catch", () => {
    const source = readFileSync("src/server/queue/worker.ts", "utf8");
    expect(source).toMatch(/try \{\s+const \{ tacheCorrectionsAuto \}/);
    expect(source).toContain("corrections-auto en échec");
  });
});
