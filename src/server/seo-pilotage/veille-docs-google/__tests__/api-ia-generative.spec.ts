// P-gsc-2-veille : la veille mensuelle (G2-2) regarde aussi si l'API Search Console propose l'IA générative.
import { describe, expect, it, vi } from "vitest";
import { apiIaGenerativeDisponible, tablesTouchees, tacheVeilleDocsGoogle } from "../index";

const ENV = { SEO_VEILLE_GOOGLE_ENABLED: "true" };
const MAINTENANT = () => new Date("2027-01-01T07:22:00Z");

const document = (valeurs: string[] | null) =>
  JSON.stringify({
    schemas: {
      SearchAnalyticsQueryRequest: {
        properties: valeurs
          ? { type: { type: "string" }, scope: { type: "string", enum: valeurs } }
          : { type: { type: "string" } },
      },
    },
  });
const AVEC = document(["SCOPE_UNSPECIFIED", "OVERALL", "GENERATIVE_AI"]);
const SANS = document(null);

const reseau = (api: string, statut = 200) =>
  vi.fn(async (u: string | URL | Request) =>
    String(u).includes("$discovery")
      ? new Response(api, { status: statut })
      : new Response("", { status: 200 }),
  ) as unknown as typeof fetch;

function prismaFactice() {
  let valeur: unknown = null;
  return {
    contentGenConfig: {
      findUnique: vi.fn(async () => (valeur ? { value: valeur } : null)),
      upsert: vi.fn(async (a: { create: { value: unknown } }) => {
        valeur = a.create.value;
        return {};
      }),
    },
  } as never;
}

describe("apiIaGenerativeDisponible", () => {
  it("publiée, absente, ou illisible (jamais « absente » par défaut)", () => {
    expect(apiIaGenerativeDisponible(AVEC)).toBe(true);
    expect(apiIaGenerativeDisponible(SANS)).toBe(false);
    expect(apiIaGenerativeDisponible("{}")).toBeNull();
    expect(apiIaGenerativeDisponible("<html>")).toBeNull();
  });
});

describe("entrées de la documentation", () => {
  it("une annonce sur l'API Search Console et l'IA générative est à relire", () => {
    expect(
      tablesTouchees({
        titre: "Search Console API",
        texte: "Generative AI performance data is now available.",
      }),
    ).toEqual(["api-ia-generative"]);
    expect(tablesTouchees({ titre: "Generative AI", texte: "Guidance for content." })).toEqual([]);
  });
});

describe("tâche mensuelle", () => {
  it("API publiée : un ticket et une alerte, une seule fois", async () => {
    const prisma = prismaFactice();
    const alerter = vi.fn(async () => true);
    const deps = { prisma, alerter, env: ENV, fetcher: reseau(AVEC), maintenant: MAINTENANT };
    expect(await tacheVeilleDocsGoogle(deps)).toMatchObject({
      issue: "fait",
      apiIaGenerative: "publiee",
      touchent: 1,
    });
    expect(await tacheVeilleDocsGoogle(deps)).toMatchObject({ touchent: 0 });
    expect(alerter).toHaveBeenCalledTimes(1);
  });
  it("API absente : rien à relire", async () => {
    const alerter = vi.fn(async () => true);
    expect(
      await tacheVeilleDocsGoogle({
        prisma: prismaFactice(),
        alerter,
        env: ENV,
        fetcher: reseau(SANS),
        maintenant: MAINTENANT,
      }),
    ).toMatchObject({ issue: "fait", apiIaGenerative: "absente", touchent: 0 });
    expect(alerter).not.toHaveBeenCalled();
  });
  it("document injoignable : « indisponible », pas « absente »", async () => {
    expect(
      await tacheVeilleDocsGoogle({
        prisma: prismaFactice(),
        env: ENV,
        fetcher: reseau("", 503),
        maintenant: MAINTENANT,
      }),
    ).toMatchObject({ apiIaGenerative: "indisponible" });
  });
  it.each([
    ["sources_illisibles", 500, ""],
    ["format_inconnu", 200, "<html><h2>Intro</h2><p>x</p></html>"],
  ])(
    "pages aveugles (%s) : le saut reste signalé même si l'API est lue",
    async (motif, statut, page) => {
      const fetcher = vi.fn(async (u: string | URL | Request) =>
        String(u).includes("$discovery")
          ? new Response(SANS, { status: 200 })
          : new Response(page, { status: statut }),
      ) as unknown as typeof fetch;
      expect(
        await tacheVeilleDocsGoogle({
          prisma: prismaFactice(),
          env: ENV,
          fetcher,
          maintenant: MAINTENANT,
        }),
      ).toEqual({ issue: "saute", motif });
    },
  );
});
