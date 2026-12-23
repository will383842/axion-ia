import { describe, expect, it } from "vitest";

import { filtrerEntreesRetirees } from "@/lib/seo/plan-retraits";
import { tacheCorrectionsAuto, PLAFOND_JOUR, type DepsCorrectionsAuto } from "../tache";

const MAINTENANT = new Date("2026-12-23T10:00:00.000Z");
const ENV = { SEO_CORRECTIONS_AUTO_ENABLED: "true", CONTENT_PILOTAGE_SEO: "true" };
const URL_DE = (c: string) => `https://axion-ia.com${c}`;

interface Opp {
  cible: string;
  etat: string;
  creeLe: Date;
  details: Record<string, unknown>;
}
const opp = (chemin: string, plus: Partial<Opp> = {}, motif = "introuvable_404"): Opp => ({
  cible: `retirer_du_plan:${chemin}`,
  etat: "ouverte",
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
}) {
  const config = new Map<string, unknown>([
    [
      "seo:coherence-plan",
      {
        termine: true,
        leJour: o.leJour ?? "2026-12-23",
        ecarts:
          o.ecarts ??
          o.opps.map((p) => ({
            url: URL_DE(String(p.details["chemin"])),
            motif: "statut_non_200",
            detail: "404",
            sousPlan: "/sitemap/pages.xml",
          })),
      },
    ],
    ["kill_switch", { active: o.killSwitch === true }],
  ]);
  const journal: Array<Record<string, unknown>> = [];
  const base = {
    contentGenConfig: {
      findUnique: async (a: { where: { key: string } }) =>
        config.has(a.where.key) ? { value: config.get(a.where.key) } : null,
      upsert: async (a: { where: { key: string }; create: { value: unknown } }) => {
        config.set(a.where.key, a.create.value);
      },
    },
    seoOpportunite: { findMany: async () => o.opps },
    seoModification: {
      count: async () => journal.filter((j) => j["etat"] === "appliquee").length,
      create: async (a: { data: Record<string, unknown> }) => {
        journal.push({ ...a.data });
      },
      updateMany: async (a: { where: { url: string }; data: Record<string, unknown> }) => {
        for (const j of journal) if (j["url"] === a.where.url) Object.assign(j, a.data);
        return { count: 1 };
      },
    },
    gscPageJour: {
      findMany: async () => (o.clics ?? []).map((chemin) => ({ chemin })),
    },
  };
  const prisma = { ...base, $transaction: async (f: (tx: unknown) => unknown) => f(base) };
  return { prisma: prisma as unknown as DepsCorrectionsAuto["prisma"], config, journal };
}
const retires = (c: Map<string, unknown>) =>
  ((c.get("seo:plan-retraits") as { retraits?: Array<{ chemin: string }> })?.retraits ?? []).map(
    (r) => r.chemin,
  );
const lancer = (f: ReturnType<typeof faux>, env: Record<string, string> = ENV) =>
  tacheCorrectionsAuto({ prisma: f.prisma, maintenant: () => MAINTENANT, env });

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
      const f = avec({ motif: "redirection", sousPlan });
      await lancer(f);
      expect(retires(f.config)).toEqual([]);
      expect(f.journal).toEqual([]);
    },
  );

  it.each(["/sitemap-blog.xml", "/sitemap-presse.xml"])("plan %s filtré : retrait", async (sp) => {
    const f = avec({ motif: "redirection", sousPlan: sp });
    await lancer(f);
    expect(retires(f.config)).toEqual(["/fr/a"]);
  });
});
