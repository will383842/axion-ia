import { describe, expect, it, vi } from "vitest";

import { signalerModificationsIndexNow, urlDuSite, URL_MAX } from "../indexnow";
import { agregerPages, lirePlausible } from "../plausible";
import { classerOrigine, cheminSeul } from "../referents";
import { cumulerParChemin, fusionner, lireSentry, SEUIL_ERREURS_REPETEES } from "../sentry";
import { sourcesSiteActif, tacheSourcesSite } from "../tache";

const reponse = (corps: unknown, ok = true): Response =>
  ({ ok, status: ok ? 200 : 500, json: async () => corps }) as unknown as Response;

describe("référents : IA bien classées", () => {
  it.each([
    ["chatgpt.com", "", "chatgpt"],
    ["Google", "https://chat.openai.com/", "chatgpt"],
    ["Perplexity", "", "perplexity"],
    ["claude.ai", "", "claude"],
    ["Google", "gemini.google.com", "gemini"],
    ["Bing", "copilot.microsoft.com", "copilot"],
  ])("source %s / référent %s → IA %s", (source, ref, ia) => {
    expect(classerOrigine(source, ref)).toEqual({ origine: "ia", ia });
  });
  it("Google et Bing restent des moteurs ; le reste est ignoré", () => {
    expect(classerOrigine("Google", "")).toEqual({ origine: "google" });
    expect(classerOrigine("Bing", "")).toEqual({ origine: "bing" });
    expect(classerOrigine("Facebook", "facebook.com")).toBeNull();
  });
  it("un chemin perd domaine, requête et fragment", () => {
    expect(cheminSeul("https://axion-ia.com/fr/x?email=a@b.c#t")).toBe("/fr/x");
    expect(cheminSeul("/fr/y?z=1")).toBe("/fr/y");
    expect(cheminSeul("pas-un-chemin")).toBeNull();
  });
});

describe("Plausible", () => {
  it("clé absente → indisponible, sans appel réseau", async () => {
    const appel = vi.fn();
    expect(await lirePlausible({}, appel)).toEqual({
      statut: "indisponible",
      raison: "plausible_non_configure",
    });
    expect(appel).not.toHaveBeenCalled();
  });
  it("panne → indisponible, sans clé ni URL dans le motif", async () => {
    const r = await lirePlausible(
      { PLAUSIBLE_API_KEY: "secret-xyz", PLAUSIBLE_SITE_ID: "s" },
      async () => {
        throw new Error("secret-xyz https://x");
      },
    );
    expect(r.statut).toBe("indisponible");
    expect(JSON.stringify(r)).not.toContain("secret");
  });
  it("agrège par page : moteurs, IA, conversions nulles sans objectif", () => {
    const l = agregerPages(
      [
        { dimensions: ["/fr/a?x=1", "Google", ""], metrics: [4] },
        { dimensions: ["/fr/a", "chatgpt.com", ""], metrics: [2] },
        { dimensions: ["/fr/a", "Google", "gemini.google.com"], metrics: [1] },
        { dimensions: ["/fr/b", "Bing", ""], metrics: [3] },
        { dimensions: ["/fr/b", "Facebook", ""], metrics: [9] },
      ],
      null,
    );
    expect(l[0]).toMatchObject({
      page: "/fr/a",
      google: 4,
      ia: 3,
      parIA: { chatgpt: 2, gemini: 1 },
      conversions: null,
    });
    expect(l[1]).toMatchObject({ page: "/fr/b", bing: 3 });
  });
  it("avec un objectif : conversions par page (0 si aucune)", async () => {
    const appel = vi
      .fn()
      .mockResolvedValueOnce(
        reponse({ results: [{ dimensions: ["/fr/a", "Google", ""], metrics: [1] }] }),
      )
      .mockResolvedValueOnce(reponse({ results: [{ dimensions: ["/fr/a"], metrics: [5] }] }));
    const r = await lirePlausible(
      { PLAUSIBLE_API_KEY: "k", PLAUSIBLE_SITE_ID: "s", PLAUSIBLE_GOAL_CONVERSION: "Contact" },
      appel,
    );
    expect(r).toMatchObject({ statut: "ok", pages: [{ page: "/fr/a", conversions: 5 }] });
  });
});

describe("Sentry", () => {
  it("jeton absent → indisponible, sans appel", async () => {
    const appel = vi.fn();
    expect((await lireSentry(new Set(), {}, appel)).statut).toBe("indisponible");
    expect(appel).not.toHaveBeenCalled();
  });
  it("refus → indisponible", async () => {
    const r = await lireSentry(
      new Set(),
      { SENTRY_READ_TOKEN: "t", SENTRY_ORG_SLUG: "o" },
      async () => reponse({}, false),
    );
    expect(r.statut).toBe("indisponible");
  });
  it("seul SENTRY_AUTH_TOKEN (jeton de build) → indisponible, sans appel", async () => {
    const appel = vi.fn();
    const r = await lireSentry(new Set(), { SENTRY_AUTH_TOKEN: "t", SENTRY_ORG_SLUG: "o" }, appel);
    expect(r).toEqual({ statut: "indisponible", raison: "sentry_non_configure" });
    expect(appel).not.toHaveBeenCalled();
  });
  it("organisation absente → indisponible, sans valeur par défaut ni appel", async () => {
    const appel = vi.fn();
    const r = await lireSentry(new Set(), { SENTRY_READ_TOKEN: "t" }, appel);
    expect(r).toEqual({ statut: "indisponible", raison: "organisation_non_configuree" });
    expect(appel).not.toHaveBeenCalled();
  });
  it("alerte seulement pour une page indexée aux erreurs répétées ; les paramètres sont retirés", () => {
    const s = cumulerParChemin([
      { url: "https://axion-ia.com/fr/a?token=zz", "count()": SEUIL_ERREURS_REPETEES },
      { url: "https://axion-ia.com/fr/a", "count()": 1 },
      { url: "https://axion-ia.com/fr/b", "count()": 50 },
    ]);
    expect(s.get("/fr/a")).toBe(SEUIL_ERREURS_REPETEES + 1);
    const f = fusionner(s, new Map(), new Set(["/fr/a"]));
    expect(f.alertes).toEqual(["/fr/a"]);
    expect(JSON.stringify(f)).not.toContain("token");
  });
});

describe("IndexNow", () => {
  const base = (lignes: Array<{ url: string | null; appliqueeLe: Date }>, curseur?: string) => {
    let c: unknown = curseur ? { value: { dernier: curseur } } : null;
    const prisma = {
      seoModification: {
        findMany: vi.fn(async (a: { where: { appliqueeLe: { gt: Date } } }) =>
          lignes.filter((l) => l.appliqueeLe > a.where.appliqueeLe.gt),
        ),
      },
      contentGenConfig: {
        findUnique: vi.fn(async () => c),
        upsert: vi.fn(async (a: { update: { value: unknown } }) => {
          c = { value: a.update.value };
        }),
      },
    };
    return prisma as never;
  };
  const env = { SOURCES_SITE_INDEXNOW_ENABLED: "true", INDEXNOW_KEY: "cle-secrete-123" };
  const lignes = [
    { url: "/fr/a?x=1", appliqueeLe: new Date("2026-12-03T10:00:00Z") },
    { url: "https://autre.org/fr/b", appliqueeLe: new Date("2026-12-03T11:00:00Z") },
  ];

  it("éteint par défaut", async () => {
    const s = vi.fn();
    expect(
      await signalerModificationsIndexNow({ prisma: base(lignes), env: {}, soumettre: s }),
    ).toEqual({
      issue: "saute",
      motif: "indexnow_eteint",
    });
    expect(s).not.toHaveBeenCalled();
  });
  it("idempotent : un second passage n'envoie rien", async () => {
    const prisma = base(lignes);
    const s = vi.fn(async () => ({ accepted: "e", attempts: [] }));
    const maintenant = new Date("2026-12-04T08:00:00Z");
    const a = await signalerModificationsIndexNow({
      prisma,
      env,
      soumettre: s as never,
      maintenant,
    });
    expect(a).toEqual({ issue: "fait", envoyees: 1, acceptee: true });
    expect(s).toHaveBeenCalledWith(
      "axion-ia.com",
      "cle-secrete-123",
      ["https://axion-ia.com/fr/a"],
      expect.anything(),
    );
    const b = await signalerModificationsIndexNow({
      prisma,
      env,
      soumettre: s as never,
      maintenant,
    });
    expect(b).toEqual({ issue: "saute", motif: "rien_de_nouveau" });
    expect(s).toHaveBeenCalledTimes(1);
  });
  it("échec : le curseur n'avance pas, le même lot repart", async () => {
    const prisma = base(lignes);
    const s = vi.fn(async () => ({ accepted: null, attempts: [] }));
    const maintenant = new Date("2026-12-04T08:00:00Z");
    await signalerModificationsIndexNow({ prisma, env, soumettre: s as never, maintenant });
    await signalerModificationsIndexNow({ prisma, env, soumettre: s as never, maintenant });
    expect(s).toHaveBeenCalledTimes(2);
  });
  it("borné à URL_MAX et clé absente = saut", async () => {
    expect(URL_MAX).toBe(100);
    const r = await signalerModificationsIndexNow({
      prisma: base(lignes),
      env: { SOURCES_SITE_INDEXNOW_ENABLED: "true" },
    });
    expect(r).toEqual({ issue: "saute", motif: "cle_indexnow_absente" });
  });
  it("urlDuSite refuse un autre hôte et retire la requête", () => {
    expect(urlDuSite("/fr/a?q=1#x", "axion-ia.com")).toBe("https://axion-ia.com/fr/a");
    expect(urlDuSite("https://autre.org/fr/a", "axion-ia.com")).toBeNull();
  });
});

describe("tâche sources-site", () => {
  it("éteinte par défaut ; seul « true » exact l'allume", async () => {
    expect(sourcesSiteActif({ SOURCES_SITE_ENABLED: "TRUE" })).toBe(false);
    expect(sourcesSiteActif({ SOURCES_SITE_ENABLED: "true" })).toBe(true);
    expect(await tacheSourcesSite({ prisma: {} as never })).toEqual({
      issue: "saute",
      motif: "sources_site_eteint",
    });
  });
  it("témoin : une source qui rendrait 0 au lieu d'« indisponible » fait rougir le contrat", async () => {
    const r = await lireSentry(new Set(), {}, vi.fn());
    // Si le code rendait { statut: "ok", pages: [] }, cette ligne rougirait.
    expect(r).not.toMatchObject({ statut: "ok" });
  });
});
