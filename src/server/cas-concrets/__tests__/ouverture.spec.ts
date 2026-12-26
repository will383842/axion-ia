/** Ouvrir et réconcilier : base et cache de Next simulés. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: new Map<string, unknown>(),
  panne: false,
  doublon: false,
  creations: [] as string[],
  revalidations: [] as string[],
  purges: 0,
  purgeRatee: false,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    setting: {
      findMany: async ({ where }: { where: { key: { startsWith: string } } }) => {
        if (h.panne) throw new Error("base en panne");
        return [...h.lignes]
          .filter(([k]) => k.startsWith(where.key.startsWith))
          .map(([key, value]) => ({ key, value }));
      },
      create: async ({ data }: { data: { key: string; value: unknown } }) => {
        if (h.doublon || h.lignes.has(data.key))
          throw Object.assign(new Error("doublon"), { code: "P2002" });
        h.creations.push(data.key);
        h.lignes.set(data.key, data.value);
        return data;
      },
    },
  },
}));
/* Le fichier réel ouvre toutes les vagues : on en referme pour garder ces scénarios éprouvés. */
vi.mock("@/lib/cas-concrets/vagues-config", async (original) => {
  const reel = await original<typeof import("@/lib/cas-concrets/vagues-config")>();
  return { ...reel, VAGUES: reel.VAGUES.map((v, i) => ({ ...v, publiee: i < 3 })) };
});
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => h.revalidations.push(p) }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({
  purgerToutEdge: async () => {
    h.purges++;
    return { purgee: !h.purgeRatee, configure: true };
  },
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));

// eslint-disable-next-line no-restricted-imports
import { GET, POST } from "@/app/api/internal/cas-concrets/vagues/route";
import { casParId, tousLesCas } from "@/lib/cas-concrets/chargeur";
import { oublierOuvertures } from "@/lib/cas-concrets/etat-effectif";
import { CLE_CONTROLE, CLE_OUVERTURE_AUTO, cleVague } from "@/lib/cas-concrets/ouverture-etat";
import { reglesDePublication } from "@/lib/cas-concrets/publication";
import { urlCas } from "@/lib/cas-concrets/seo";
import { verifierVagues } from "@/lib/cas-concrets/vagues";
import { VAGUES } from "@/lib/cas-concrets/vagues-config";

import { CAS_JAMAIS_OUVERTS, adressesAttendues, ouvrirProchaine, reconcilier } from "../ouverture";
import { reconcilierAuDemarrage } from "../reconcilier-au-demarrage";

const PREMIERE_FERMEE = VAGUES.find((v) => !v.publiee)!;
const DERNIERE_OUVERTE = VAGUES.filter((v) => v.publiee).at(-1)!;
// Bien après les dates du plancher et de toutes les vagues : 10:00 à Paris.
const MAINTENANT = new Date("2027-03-02T09:00:00.000Z");
const controle = {
  debut: "2027-03-02T07:30:00.000Z",
  fin: "2027-03-02T07:35:00.000Z",
  sha: "abc",
  vert: true,
  derniereVague: DERNIERE_OUVERTE.nom,
  pages: 40,
  defauts: [],
};
const slug = (id: string) => casParId(id)!.slug;

beforeEach(() => {
  h.lignes = new Map<string, unknown>([
    [CLE_OUVERTURE_AUTO, { mode: "marche" }],
    [CLE_CONTROLE, controle],
  ]);
  h.panne = false;
  h.doublon = false;
  h.creations = [];
  h.revalidations = [];
  h.purges = 0;
  h.purgeRatee = false;
  oublierOuvertures();
});

describe("aucune ligne de la base ne peut produire une configuration refusée", () => {
  it("toutes les vagues ouvertes respectent les règles de publication", () => {
    const toutes = VAGUES.map((v) => ({ ...v, publiee: true }));
    expect(verifierVagues(toutes, tousLesCas(), reglesDePublication())).toEqual([]);
  });
});

describe("ouvrirProchaine", () => {
  it("ouvre la première vague fermée, puis invalide sans purger (la purge suit la réponse)", async () => {
    const r = await ouvrirProchaine(MAINTENANT);
    expect(r).toMatchObject({ ouverte: PREMIERE_FERMEE.nom });
    expect(h.creations).toEqual([cleVague(PREMIERE_FERMEE.nom)]);
    expect(h.lignes.get(cleVague(PREMIERE_FERMEE.nom))).toEqual({
      date: "2027-03-02",
      ouverteLe: MAINTENANT.toISOString(),
    });
    expect(h.revalidations).toContain("/[locale]/cas-concrets/[slug]");
    expect(h.revalidations).toContain(`/fr/cas-concrets/${slug(PREMIERE_FERMEE.cas[0]!)}`);
    expect(h.purges).toBe(0);
  });

  it("un second appel le même jour n'écrit rien", async () => {
    await ouvrirProchaine(MAINTENANT);
    await expect(ouvrirProchaine(MAINTENANT)).resolves.toHaveProperty("attendre");
    expect(h.creations).toHaveLength(1);
  });

  it("mode arrêt, essai, absent ou illisible : aucune écriture", async () => {
    for (const mode of [{ mode: "arret" }, { mode: "essai" }, undefined, "marche"]) {
      h.lignes.set(CLE_OUVERTURE_AUTO, mode);
      await expect(ouvrirProchaine(MAINTENANT)).resolves.toHaveProperty("attendre");
    }
    expect(h.creations).toEqual([]);
    expect(h.purges).toBe(0);
  });

  it("contrôle rouge : aucune écriture", async () => {
    h.lignes.set(CLE_CONTROLE, { ...controle, vert: false });
    await expect(ouvrirProchaine(MAINTENANT)).resolves.toHaveProperty("attendre");
    expect(h.creations).toEqual([]);
  });

  it("doublon en base : « déjà ouverte », sans erreur ni invalidation", async () => {
    h.doublon = true;
    await expect(ouvrirProchaine(MAINTENANT)).resolves.toEqual({
      attendre: `${PREMIERE_FERMEE.nom} est déjà ouverte`,
    });
    expect(h.purges).toBe(0);
  });
});

describe("reconcilier", () => {
  it("aucune vague ouverte en base : rien n'est invalidé", async () => {
    await expect(reconcilier()).resolves.toEqual({ adresses: 0 });
    expect(h.revalidations).toEqual([]);
  });

  it("base muette : erreur, ZÉRO invalidation, même avec une mémoire", async () => {
    await ouvrirProchaine(MAINTENANT);
    h.revalidations = [];
    h.purges = 0;
    h.panne = true;
    await expect(reconcilier()).rejects.toThrow("base en panne");
    expect(h.revalidations).toEqual([]);
    expect(h.purges).toBe(0);
  });
});

describe("adressesAttendues", () => {
  it("les ouvertes portent vague et type ; les interdits et la vague suivante sont à sonder", () => {
    const a = adressesAttendues(VAGUES);
    const ouvertes = new Set(a.ouvertes.map((p) => p.url));
    expect(a.ouvertes.some((p) => p.type === "situation")).toBe(true);
    expect(a.ouvertes.every((p) => /^vague-\d+$/.test(p.vague))).toBe(true);
    for (const id of PREMIERE_FERMEE.cas) expect(a.fermees).toContain(urlCas(slug(id)));
    for (const url of a.fermees) expect(ouvertes.has(url)).toBe(false);
    for (const id of CAS_JAMAIS_OUVERTS) {
      const c = casParId(id);
      if (c) expect(a.fermees).toContain(urlCas(c.slug));
    }
  });
});

describe("toutes les vagues ouvertes", () => {
  it("les adresses se calculent sans erreur, sans aucun cas interdit", () => {
    const a = adressesAttendues(VAGUES.map((v) => ({ ...v, publiee: true })));
    expect(a.ouvertes.filter((p) => p.type === "cas")).toHaveLength(
      VAGUES.flatMap((v) => v.cas).length,
    );
    const ouvertes = new Set(a.ouvertes.map((p) => p.url));
    for (const url of a.fermees) expect(ouvertes.has(url)).toBe(false);
  });
});

describe("route interne", () => {
  const requete = (corps?: unknown, secret = "s3cret") =>
    new Request("http://x/api/internal/cas-concrets/vagues", {
      method: corps ? "POST" : "GET",
      headers: { "X-Revalidate-Secret": secret },
      ...(corps ? { body: JSON.stringify(corps) } : {}),
    }) as never;

  it("sans secret ou mauvais secret : refus sans lecture ni écriture", async () => {
    vi.stubEnv("REVALIDATE_SECRET", "");
    expect((await GET(requete())).status).toBe(503);
    vi.stubEnv("REVALIDATE_SECRET", "s3cret");
    expect((await POST(requete({ action: "ouvrir" }, "faux"))).status).toBe(401);
    expect((await POST(requete({ action: "fermer" }))).status).toBe(400);
    expect(h.creations).toEqual([]);
    vi.unstubAllEnvs();
  });

  it("GET rend mode, ouvertes, fermees, prochaine, dernierControle", async () => {
    vi.stubEnv("REVALIDATE_SECRET", "s3cret");
    const corps = await (await GET(requete())).json();
    expect(corps).toMatchObject({ mode: "marche", dernierControle: controle });
    expect(corps.prochaine.nom).toBe(PREMIERE_FERMEE.nom);
    expect(corps.ouvertes.length).toBeGreaterThan(0);
    expect(corps.fermees.length).toBeGreaterThan(0);
    vi.unstubAllEnvs();
  });

  it("purger : 200 si Cloudflare est vidé, 503 sinon", async () => {
    vi.stubEnv("REVALIDATE_SECRET", "s3cret");
    expect((await POST(requete({ action: "purger" }))).status).toBe(200);
    h.purgeRatee = true;
    expect((await POST(requete({ action: "purger" }))).status).toBe(503);
    expect(h.purges).toBe(2);
    vi.unstubAllEnvs();
  });

  it("base muette : 503", async () => {
    vi.stubEnv("REVALIDATE_SECRET", "s3cret");
    h.panne = true;
    expect((await GET(requete())).status).toBe(503);
    expect((await POST(requete({ action: "reconcilier" }))).status).toBe(503);
    expect(h.purges).toBe(0);
    vi.unstubAllEnvs();
  });
});

describe("réconciliation au démarrage", () => {
  const env = { REVALIDATE_SECRET: "s", DATABASE_URL: "postgresql://x", NODE_ENV: "production" };

  const actions = (appeler: ReturnType<typeof vi.fn>) =>
    appeler.mock.calls.map((c) => JSON.parse((c[1] as { body: string }).body).action);

  it("réconcilie, PUIS purge, et recommence la purge ratée", async () => {
    const appeler = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ adresses: 7 }))
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(Response.json({ purgee: true }));
    await expect(reconcilierAuDemarrage({ env, appeler, attendreMs: 1 })).resolves.toBe(true);
    expect(actions(appeler)).toEqual(["reconcilier", "purger", "purger"]);
  });

  it("recommence jusqu'au 200 ; aucune purge si la base n'a rien ouvert", async () => {
    const appeler = vi
      .fn()
      .mockRejectedValueOnce(new Error("pas encore"))
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValue(Response.json({ adresses: 0 }));
    await expect(reconcilierAuDemarrage({ env, appeler, attendreMs: 1 })).resolves.toBe(true);
    expect(appeler).toHaveBeenCalledTimes(3);
  });

  it("jamais à la construction ni sans secret", async () => {
    const appeler = vi.fn();
    for (const e of [
      { ...env, DATABASE_URL: "postgresql://stub.invalid" },
      { ...env, NEXT_PHASE: "phase-production-build" },
      { ...env, REVALIDATE_SECRET: "" },
    ])
      await expect(reconcilierAuDemarrage({ env: e, appeler, attendreMs: 1 })).resolves.toBe(false);
    expect(appeler).not.toHaveBeenCalled();
  });
});
