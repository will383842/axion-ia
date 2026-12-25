import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { collecterDossiersCloudflare, REQUETE_DOSSIERS } from "../dossiers-cloudflare";
import { agregerParDossier, dossierDe, typeFichier } from "../dossiers";
import { categorieGaspillage, partGaspillee, pagesSansPassage } from "../gaspillage";
import { blocageCouvreUnePage, construirePropositions } from "../propositions";
import { tacheExplorationDossiers } from "../tache-dossiers";

const ENV_OK = { CLOUDFLARE_API_TOKEN: "jeton-test", CLOUDFLARE_ZONE_ID: "zone-test" };
const NOW = () => new Date("2026-12-07T06:00:00Z");
const ADMIN = "admin-secret-x1";
const UA_G = "Mozilla/5.0 Googlebot/2.1";

const dnsVrai = {
  reverse: async (ip: string) =>
    ip === "66.249.66.1" ? ["crawl-66-249-66-1.googlebot.com"] : ["evil.example.net"],
  resolve: async () => ["66.249.66.1"],
};

const groupe = (ip: string, chemin: string, code: number, n: number, ua = UA_G, q = "") => ({
  count: n,
  avg: { originResponseDurationMs: 120 },
  dimensions: {
    clientIP: ip,
    userAgent: ua,
    clientRequestPath: chemin,
    clientRequestQuery: q,
    edgeResponseStatus: code,
    edgeResponseContentTypeName: "html",
  },
});

const rep = (g: unknown[]) =>
  new Response(
    JSON.stringify({ data: { viewer: { zones: [{ httpRequestsAdaptiveGroups: g }] } } }),
    { status: 200 },
  );

describe("dossier = premier segment (après la langue)", () => {
  it("regroupe, masque le préfixe admin, jette la requête", () => {
    expect(dossierDe("/fr/formations/x", ADMIN)).toBe("/fr/formations");
    expect(dossierDe("/fr", ADMIN)).toBe("/fr");
    expect(dossierDe("/api/health", ADMIN)).toBe("/api");
    expect(dossierDe("/_next/data/abc/fr.json", ADMIN)).toBe("/_next/data");
    expect(dossierDe(`/fr/${ADMIN}/prospection`, ADMIN)).toBe("/(console-admin)");
    expect(dossierDe("/en/about", ADMIN)).toBe("/en/about");
    expect(typeFichier("text/html; charset=utf-8")).toBe("html");
    expect(typeFichier("json")).toBe("json");
  });
});

describe("part gaspillée", () => {
  it("classe api, _next/data, admin, en, paramètres, anciennes adresses", () => {
    const c = (p: string, code = 200, q = false) => categorieGaspillage(p, code, q, ADMIN);
    expect(c("/api/x")).toBe("api");
    expect(c("/_next/data/a.json")).toBe("next_data");
    expect(c(`/fr/${ADMIN}/x`)).toBe("admin");
    expect(c("/en/about")).toBe("en");
    expect(c("/fr/blog", 200, true)).toBe("parametres");
    expect(c("/fr/vieux", 301)).toBe("anciennes_adresses");
    expect(c("/fr/vieux", 404)).toBe("anciennes_adresses");
    expect(c("/fr/blog", 200)).toBeNull();
    expect(
      partGaspillee([
        { passages: 90, gaspilles: 0 },
        { passages: 10, gaspilles: 10 },
      ]),
    ).toBeCloseTo(0.1);
    expect(partGaspillee([])).toBe(0);
  });

  it("pages indexables sans passage : non évaluable avant 28 jours d'historique", () => {
    const vus = new Map([["/fr/a", "2026-12-01"]]);
    expect(pagesSansPassage(["/fr/a", "/fr/b"], vus, "2026-12-05", "2026-12-07")).toBeNull();
    expect(pagesSansPassage(["/fr/a", "/fr/b"], vus, "2026-10-01", "2026-12-07")).toEqual([
      "/fr/b",
    ]);
  });
});

describe("Cloudflare : seul un Googlebot vérifié par DNS inverse est compté", () => {
  it("un faux Googlebot est écarté, un robot d'IA n'est jamais compté", async () => {
    const f = vi.fn(async () =>
      rep([
        groupe("66.249.66.1", "/fr/blog/a", 200, 10),
        groupe("203.0.113.7", "/fr/blog/a", 200, 99),
        groupe("66.249.66.1", "/api/x", 404, 4),
        groupe("66.249.66.1", "/fr/blog/a", 200, 50, "GPTBot/1.1"),
      ]),
    );
    const r = await collecterDossiersCloudflare({
      env: ENV_OK,
      fetchFn: f as never,
      maintenant: NOW,
      dns: dnsVrai,
      adminSegment: ADMIN,
    });
    if (r.statut !== "ok") throw new Error("attendu ok");
    const total = r.lignes.reduce((s, l) => s + l.nombre, 0);
    expect(total).toBe(14 * r.jours.length);
    expect(r.ecartes).toBeGreaterThan(0);
    expect(JSON.stringify(r)).not.toMatch(/66\.249|203\.0\.113|GPTBot/);
    expect(r.lignes.every((l) => !l.dossier.includes("gptbot"))).toBe(true);
    const corps = String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body);
    expect(corps).not.toMatch(/mutation/i);
    expect(REQUETE_DOSSIERS).toContain("clientRequestPath");
  });

  it("sans jeton : « indisponible », aucun appel réseau", async () => {
    const f = vi.fn();
    const r = await collecterDossiersCloudflare({
      env: {},
      fetchFn: f as never,
      maintenant: NOW,
    });
    expect(r.statut).toBe("indisponible");
    expect(f).not.toHaveBeenCalled();
  });
});

describe("propositions", () => {
  const lignes = agregerParDossier([
    { dossier: "/api", code: 404, nombre: 40, type: "json", ms: 50, gaspille: "api" as const },
    {
      dossier: "/(console-admin)",
      code: 200,
      nombre: 30,
      type: "html",
      ms: 80,
      gaspille: "admin" as const,
    },
    {
      dossier: "/fr/blog",
      code: 200,
      nombre: 200,
      type: "html",
      ms: 90,
      gaspille: null,
    },
    {
      dossier: "/en/about",
      code: 301,
      nombre: 60,
      type: "html",
      ms: 20,
      gaspille: "en" as const,
    },
  ]);

  it("technique_autorisee pour /api et l'admin, accord_will pour tout dossier public", () => {
    const { propositions } = construirePropositions(lignes, []);
    const p = (d: string) => propositions.find((x) => x.dossier === d);
    expect(p("/api")?.autorisation).toBe("technique_autorisee");
    expect(p("/(console-admin)")?.autorisation).toBe("technique_autorisee");
    expect(p("/en/about")?.autorisation).toBe("accord_will");
    expect(p("/fr/blog")).toBeUndefined();
  });

  it("un blocage qui couvre une URL du sitemap est refusé", () => {
    expect(blocageCouvreUnePage("/en/about", ["/en/about/x", "/fr/a"])).toBe(true);
    expect(blocageCouvreUnePage("/api", ["/fr/a"])).toBe(false);
    const { propositions, refusees } = construirePropositions(lignes, ["/en/about"]);
    expect(propositions.find((x) => x.dossier === "/en/about")).toBeUndefined();
    expect(refusees.map((x) => x.dossier)).toContain("/en/about");
  });
});

describe("tâche", () => {
  const prismaMock = () => {
    const upsert = vi.fn(async () => ({}));
    const lire = vi.fn(async () => null);
    return {
      upsert,
      prisma: {
        contentGenConfig: { upsert, findUnique: lire },
        siteRoute: { findMany: vi.fn(async () => [{ pathRendered: "/fr/blog" }]) },
      } as never,
    };
  };

  it("éteinte par défaut : rien lu, rien écrit", async () => {
    const f = vi.fn();
    const { upsert, prisma } = prismaMock();
    const r = await tacheExplorationDossiers({ prisma, env: ENV_OK, fetchFn: f as never });
    expect(r).toMatchObject({ issue: "saute", motif: "exploration_dossiers_eteinte" });
    expect(f).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("sans jeton : « indisponible », rien écrit", async () => {
    const { upsert, prisma } = prismaMock();
    const r = await tacheExplorationDossiers({
      prisma,
      env: { EXPLORATION_DOSSIERS_ENABLED: "true" },
      maintenant: NOW,
    });
    expect(r.issue).toBe("saute");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("allumée : écrit un instantané sans IP, sans requête, sans préfixe admin", async () => {
    const { upsert, prisma } = prismaMock();
    const r = await tacheExplorationDossiers({
      prisma,
      env: { ...ENV_OK, EXPLORATION_DOSSIERS_ENABLED: "true", ADMIN_URL_PREFIX: ADMIN },
      fetchFn: (async () =>
        rep([
          groupe("66.249.66.1", "/fr/blog/a", 200, 10, UA_G, "utm=x"),
          groupe("66.249.66.1", `/fr/${ADMIN}/x`, 200, 3),
        ])) as never,
      maintenant: NOW,
      dns: dnsVrai,
    });
    expect(r.issue).toBe("fait");
    const ecrit = JSON.stringify(upsert.mock.calls);
    expect(ecrit).not.toContain(ADMIN);
    expect(ecrit).not.toMatch(/66\.249|utm=x/);
    expect(ecrit).toContain("(console-admin)");
  });

  it.each([
    ["tronquées (plafond de lignes)", 10_000, "tronquées"],
    ["vides", 0, "aucun passage"],
  ])("réponses %s sur 7 jours : saut anormal, relevé et suivi gardés", async (_nom, n, motif) => {
    const { upsert, prisma } = prismaMock();
    const g = groupe("66.249.66.1", "/fr/blog/a", 200, 1);
    const r = await tacheExplorationDossiers({
      prisma,
      env: { ...ENV_OK, EXPLORATION_DOSSIERS_ENABLED: "true" },
      fetchFn: (async () => rep(Array.from({ length: n }, () => g))) as never,
      maintenant: NOW,
      dns: dnsVrai,
    });
    expect(r).toMatchObject({ issue: "saute", anormal: true });
    expect(JSON.stringify(r)).toContain(motif);
    expect(upsert).not.toHaveBeenCalled();
  });

  it.each([
    ["en panne", "ECONNREFUSED", false],
    ["qui répond « nom inconnu »", "ENOTFOUND", true],
  ])("DNS %s : vrai zéro écrit, panne jamais prise pour un zéro", async (_nom, code, ecrit) => {
    const { upsert, prisma } = prismaMock();
    const r = await tacheExplorationDossiers({
      prisma,
      env: { ...ENV_OK, EXPLORATION_DOSSIERS_ENABLED: "true" },
      fetchFn: (async () => rep([groupe("66.249.66.1", "/fr/blog/a", 200, 10)])) as never,
      maintenant: NOW,
      dns: {
        reverse: async () => {
          throw Object.assign(new Error(code), { code });
        },
        resolve: async () => [],
      },
    });
    expect(r).toMatchObject(ecrit ? { issue: "fait" } : { issue: "saute", anormal: true });
    expect(upsert).toHaveBeenCalledTimes(ecrit ? 2 : 0);
  });

  it("n'écrit jamais dans robots.ts", () => {
    const dir = join(process.cwd(), "src/server/seo-pilotage/exploration");
    for (const f of [
      "dossiers",
      "dossiers-cloudflare",
      "gaspillage",
      "propositions",
      "tache-dossiers",
    ]) {
      const src = readFileSync(join(dir, `${f}.ts`), "utf8");
      expect(src).not.toMatch(/writeFile|appendFile|from "node:fs"|app\/robots/);
    }
  });
});
