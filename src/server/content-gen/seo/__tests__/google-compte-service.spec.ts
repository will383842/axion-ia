// @vitest-environment node
// P-gsc-10 : compte de service Google (Search Console + Indexing) à la place du jeton personnel.
// Clé RSA fabriquée à chaque passage : aucun secret, même faux, n'est écrit dans le dépôt.
import { generateKeyPairSync, verify } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const notify = vi.hoisted(() => vi.fn(async (_e: unknown) => ({ channels: { telegram: "sent" } })));
vi.mock("@/server/notifications", () => ({ notify }));

import {
  compteServiceActif,
  controlerCompteService,
  jetonCompteService,
  reinitialiserCompteService,
} from "@/server/google-compte-service";
import {
  gscInspecterUrlDetaille,
  gscListerSitemaps,
  gscSearchAnalytics,
  gscSoumettreSitemap,
  gscTopKeywordsForUrl,
} from "../gsc-client";
import { indexingPublishUrl, isIndexingApiReady } from "../indexing-client";
import { lirePropriete } from "@/server/seo-pilotage/hote/propriete";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const PEM = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const EMAIL = "robot@projet-essai.iam.gserviceaccount.com";
const COMPTE = {
  type: "service_account",
  project_id: "projet-essai",
  private_key_id: "cle-1",
  private_key: PEM,
  client_email: EMAIL,
  token_uri: "https://pirate.example/jeton",
};
const JSON_CLE = JSON.stringify(COMPTE);
const SITE = "sc-domain:exemple.test";
const URL_JETON = "https://oauth2.googleapis.com/token";
const LECTURE = "https://www.googleapis.com/auth/webmasters.readonly";
const INDEXATION = "https://www.googleapis.com/auth/indexing";
const PERIODE = { startDate: "2030-01-01", endDate: "2030-01-02", dimensions: ["date"] as const };
const T0 = Date.parse("2030-01-01T10:00:00Z");

type Appel = { url: string; methode: string; corps: URLSearchParams; jeton: string };
let appels: Appel[] = [];

/** Réseau factice : `jeton` répond à la demande de jeton, `api` à tout le reste. */
function reseau(o: { jeton?: () => Response | Promise<Response>; api?: () => Response } = {}) {
  let n = 0;
  const f = vi.fn(async (u: string | URL | Request, init?: RequestInit) => {
    const url = String(u);
    const entetes = new Headers(init?.headers);
    appels.push({
      url,
      methode: init?.method ?? "GET",
      corps: new URLSearchParams(typeof init?.body === "string" ? init.body : ""),
      jeton: entetes.get("authorization") ?? "",
    });
    if (url.includes("oauth2")) {
      n += 1;
      return o.jeton ? o.jeton() : Response.json({ access_token: `jeton-${n}`, expires_in: 3600 });
    }
    return o.api ? o.api() : Response.json({ rows: [] });
  }) as unknown as typeof fetch;
  vi.stubGlobal("fetch", f);
  return f;
}
const demandes = () => appels.filter((a) => a.url === URL_JETON);
const api = () => appels.filter((a) => !a.url.includes("oauth2"));

const fuites: string[] = [];
beforeEach(() => {
  appels = [];
  fuites.length = 0;
  notify.mockClear();
  reinitialiserCompteService();
  for (const m of ["log", "warn", "error"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => {
      fuites.push(a.map((x) => (x instanceof Error ? `${x.stack}` : String(x))).join(" "));
    });
  }
  vi.stubEnv("GSC_PROPERTY_URL", SITE);
  vi.stubEnv("GSC_OAUTH_CLIENT_ID", "perso-id");
  vi.stubEnv("GSC_OAUTH_CLIENT_SECRET", "perso-secret");
  vi.stubEnv("GSC_OAUTH_REFRESH_TOKEN", "perso-refresh");
  vi.stubEnv("INDEXING_OAUTH_REFRESH_TOKEN", "perso-indexing");
  vi.stubEnv("SEO_GOOGLE_COMPTE_SERVICE_ENABLED", "true");
  vi.stubEnv("GSC_SA_JSON", JSON_CLE);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Rien de secret dans les journaux, les alertes ni le texte donné. */
function sansSecret(...textes: unknown[]) {
  const tout = [...fuites, JSON.stringify(notify.mock.calls), ...textes.map(String)].join("\n");
  const corpsCle = PEM.split("\n")[1]!;
  for (const s of [
    corpsCle,
    "PRIVATE KEY",
    EMAIL,
    "projet-essai",
    "jeton-1",
    "perso-",
    "SENTINELLE",
  ])
    expect(tout).not.toContain(s);
}

describe("signature", () => {
  it("jeton signé RS256, portée de lecture seule, une heure, adresse de Google imposée", async () => {
    const f = reseau();
    await jetonCompteService("lecture", { fetchImpl: f, maintenant: () => T0 });
    expect(demandes()).toHaveLength(1);
    const { corps } = demandes()[0]!;
    expect(corps.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
    const [h, c, s] = corps.get("assertion")!.split(".") as [string, string, string];
    const lire = (x: string) => JSON.parse(Buffer.from(x, "base64url").toString()) as unknown;
    expect(lire(h)).toEqual({ alg: "RS256", typ: "JWT", kid: "cle-1" });
    expect(lire(c)).toEqual({
      iss: EMAIL,
      scope: LECTURE,
      aud: URL_JETON, // jamais le `token_uri` du fichier
      iat: T0 / 1000,
      exp: T0 / 1000 + 3600,
    });
    expect(
      verify("RSA-SHA256", Buffer.from(`${h}.${c}`), publicKey, Buffer.from(s, "base64url")),
    ).toBe(true);
    expect(appels.some((a) => a.url.includes("pirate"))).toBe(false);
  });

  it.each([
    ["en base64", () => Buffer.from(JSON_CLE).toString("base64")],
    ["avec des \\n échappés deux fois", () => JSON_CLE.replaceAll("\\n", "\\\\n")],
  ])("accepte la clé %s", async (_nom, valeur) => {
    vi.stubEnv("GSC_SA_JSON", valeur());
    await expect(jetonCompteService("lecture", { fetchImpl: reseau() })).resolves.toBe("jeton-1");
  });

  it("l'Indexing API a sa propre portée et son propre jeton", async () => {
    const f = reseau();
    const a = await jetonCompteService("lecture", { fetchImpl: f });
    const b = await jetonCompteService("indexation", { fetchImpl: f });
    expect(a).not.toBe(b);
    const portee = (i: number) =>
      (
        JSON.parse(
          Buffer.from(
            demandes()[i]!.corps.get("assertion")!.split(".")[1]!,
            "base64url",
          ).toString(),
        ) as { scope: string }
      ).scope;
    expect([portee(0), portee(1)]).toEqual([LECTURE, INDEXATION]);
  });
});

describe("expiration et appels en parallèle", () => {
  it("garde le jeton, puis le renouvelle AVANT son expiration", async () => {
    const f = reseau();
    const a = (t: number) => jetonCompteService("lecture", { fetchImpl: f, maintenant: () => t });
    expect(await a(T0)).toBe("jeton-1");
    expect(await a(T0 + 54 * 60_000)).toBe("jeton-1");
    expect(await a(T0 + 56 * 60_000)).toBe("jeton-2");
    expect(demandes()).toHaveLength(2);
  });

  it("deux appels en parallèle : un seul renouvellement", async () => {
    let lacher!: () => void;
    const attente = new Promise<void>((r) => (lacher = r));
    const f = reseau({
      jeton: async () => {
        await attente;
        return Response.json({ access_token: "commun", expires_in: 3600 });
      },
    });
    const deux = Promise.all([
      jetonCompteService("lecture", { fetchImpl: f }),
      jetonCompteService("lecture", { fetchImpl: f }),
    ]);
    lacher();
    expect(await deux).toEqual(["commun", "commun"]);
    expect(demandes()).toHaveLength(1);
  });

  it("un échec partagé ne bloque pas l'essai suivant", async () => {
    let n = 0;
    const f = reseau({
      jeton: () =>
        ++n === 1
          ? new Response("{}", { status: 503 })
          : Response.json({ access_token: "apres", expires_in: 3600 }),
    });
    const r = await Promise.allSettled([
      jetonCompteService("lecture", { fetchImpl: f }),
      jetonCompteService("lecture", { fetchImpl: f }),
    ]);
    expect(r.map((x) => x.status)).toEqual(["rejected", "rejected"]);
    expect(demandes()).toHaveLength(1);
    expect(await jetonCompteService("lecture", { fetchImpl: f })).toBe("apres");
  });

  it("clé remplacée : l'ancien jeton n'est pas resservi", async () => {
    const f = reseau();
    await jetonCompteService("lecture", { fetchImpl: f });
    vi.stubEnv("GSC_SA_JSON", JSON.stringify({ ...COMPTE, private_key_id: "cle-2" }));
    expect(await jetonCompteService("lecture", { fetchImpl: f })).toBe("jeton-2");
  });
});

describe("allumé sans identifiants valides : erreur claire, alerte, jamais le jeton personnel", () => {
  const cas: Array<[string, string]> = [
    ["absent", ""],
    ["illisible", '{"SENTINELLE'],
    ["mauvais type", JSON.stringify({ ...COMPTE, type: "authorized_user" })],
    ["clé tronquée", JSON.stringify({ ...COMPTE, private_key: PEM.slice(0, 200) })],
    ["adresse étrangère", JSON.stringify({ ...COMPTE, client_email: "SENTINELLE@exemple.test" })],
  ];
  it.each(cas)("%s", async (_nom, valeur) => {
    vi.stubEnv("GSC_SA_JSON", valeur);
    const f = reseau();
    const r = await gscSearchAnalytics({ ...PERIODE }, { fetchImpl: f });
    expect(r.etat).toBe("identifiants_absents");
    expect(r.message).toContain("Compte de service");
    expect(await gscTopKeywordsForUrl("https://exemple.test/a")).toBeNull();
    expect((await gscInspecterUrlDetaille("https://exemple.test/a")).etat).toBe(
      "identifiants_absents",
    );
    expect(isIndexingApiReady()).toBe(false);
    expect(await indexingPublishUrl("https://exemple.test/a", "URL_UPDATED")).toBe("non-appele");
    expect(await lirePropriete()).toEqual({ etat: "indisponible" });
    expect(appels).toEqual([]);
    await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(1)); // une seule par cause
    expect(notify.mock.calls[0]![0]).toMatchObject({
      category: "MONITORING_ALERT",
      payload: { kind: "google_compte_service" },
    });
    await expect(jetonCompteService("lecture", { fetchImpl: f })).rejects.toThrow(
      /Compte de service/,
    );
    sansSecret(r.message);
  });

  it.each([400, 401, 403])(
    "Google refuse le jeton (%i) : refus, alerte, aucun repli",
    async (s) => {
      const f = reseau({
        jeton: () =>
          Response.json(
            { error: "invalid_grant", error_description: `SENTINELLE ${EMAIL}` },
            { status: s },
          ),
      });
      const r = await gscSearchAnalytics({ ...PERIODE }, { fetchImpl: f });
      expect(r.etat).toBe("refus");
      expect(r.message).toContain("invalid_grant");
      expect(api()).toEqual([]);
      expect(demandes().every((d) => d.corps.get("refresh_token") === null)).toBe(true);
      await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
      sansSecret(r.message);
    },
  );

  it.each([429, 503])(
    "Google indisponible (%i) puis vrai refus le même jour : deux causes, deux alertes",
    async (statut) => {
      const panne = reseau({
        jeton: () => new Response(`SENTINELLE ${EMAIL}`, { status: statut }),
      });
      const a = await gscSearchAnalytics({ ...PERIODE }, { fetchImpl: panne });
      expect(a.etat).toBe("erreur");
      expect(a.message).not.toContain("refusé");
      const refus = reseau({
        jeton: () => Response.json({ error: "invalid_grant" }, { status: 400 }),
      });
      const b = await gscSearchAnalytics({ ...PERIODE }, { fetchImpl: refus });
      expect(b.etat).toBe("refus");
      await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(2));
      expect(JSON.stringify(notify.mock.calls[1])).toContain("invalid_grant");
      expect(api()).toEqual([]);
      sansSecret(a.message, b.message);
    },
  );

  it("alerte non partie : retentée à la panne suivante", async () => {
    vi.stubEnv("GSC_SA_JSON", "");
    notify.mockResolvedValueOnce({ channels: { telegram: "failed" } });
    await gscSearchAnalytics({ ...PERIODE }, { fetchImpl: reseau() });
    await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 5));
    await gscSearchAnalytics({ ...PERIODE }, { fetchImpl: reseau() });
    await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(2));
  });

  it("réseau coupé ou réponse sans jeton : erreur sans détail sensible", async () => {
    const coupe = reseau({
      jeton: () => {
        throw new Error(`SENTINELLE ${PEM}`);
      },
    });
    const a = await gscSearchAnalytics({ ...PERIODE }, { fetchImpl: coupe });
    const b = await gscSearchAnalytics(
      { ...PERIODE },
      { fetchImpl: reseau({ jeton: () => Response.json({ autre: "SENTINELLE" }) }) },
    );
    expect([a.etat, b.etat]).toEqual(["erreur", "erreur"]);
    sansSecret(a.message, b.message);
  });
});

describe("refus de l'API", () => {
  it("401 : le jeton est jeté, l'appel suivant en demande un neuf ; alerte", async () => {
    let n = 0;
    const f = reseau({
      api: () => (++n === 1 ? new Response("{}", { status: 401 }) : Response.json({ rows: [] })),
    });
    expect((await gscSearchAnalytics({ ...PERIODE }, { fetchImpl: f })).etat).toBe("refus");
    expect((await gscSearchAnalytics({ ...PERIODE }, { fetchImpl: f })).etat).toBe("ok");
    expect(api().map((a) => a.jeton)).toEqual(["Bearer jeton-1", "Bearer jeton-2"]);
    await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
    sansSecret();
  });

  const refus403 = (reason: string) => () =>
    Response.json(
      { error: { message: `SENTINELLE ${EMAIL}`, errors: [{ reason }] } },
      { status: 403 },
    );
  it("403 : « refus » et alerte ; le corps de Google n'est jamais recopié", async () => {
    const f = reseau({ api: refus403("forbidden") });
    expect((await gscSearchAnalytics({ ...PERIODE }, { fetchImpl: f })).etat).toBe("refus");
    expect((await gscListerSitemaps({ fetchImpl: f })).etat).toBe("erreur");
    expect(await gscTopKeywordsForUrl("https://exemple.test/a")).toBeNull();
    expect(await indexingPublishUrl("https://exemple.test/a", "URL_UPDATED")).toBe("refuse");
    // une alerte par API : Search Console, Indexing
    await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(2));
    sansSecret();
  });
  it("403 de quota : pas une panne d'accès, aucune alerte d'accès", async () => {
    const f = reseau({ api: refus403("quotaExceeded") });
    expect((await gscSearchAnalytics({ ...PERIODE }, { fetchImpl: f })).etat).toBe("quota");
    await new Promise((r) => setTimeout(r, 20));
    expect(notify).not.toHaveBeenCalled();
  });

  it("soumettre un plan du site demande l'écriture : refusé sans aucun appel", async () => {
    const f = reseau();
    const r = await gscSoumettreSitemap("https://exemple.test/sitemap.xml", { fetchImpl: f });
    expect(r.etat).toBe("portee_insuffisante");
    expect(appels).toEqual([]);
  });
});

describe("éteint : comportement d'avant", () => {
  it.each(["", "false", "TRUE", "1"])("« %s » : jeton personnel, clé jamais lue", async (v) => {
    vi.resetModules(); // jeton personnel gardé en mémoire par les clients
    vi.stubEnv("SEO_GOOGLE_COMPTE_SERVICE_ENABLED", v);
    vi.stubEnv("GSC_SA_JSON", "illisible");
    expect(compteServiceActif()).toBe(false);
    const gsc = await import("../gsc-client");
    const idx = await import("../indexing-client");
    const f = reseau();
    expect((await gsc.gscSearchAnalytics({ ...PERIODE }, { fetchImpl: f })).etat).toBe("ok");
    expect(
      (await gsc.gscSoumettreSitemap("https://exemple.test/s.xml", { fetchImpl: f })).etat,
    ).toBe("ok");
    expect(await idx.indexingPublishUrl("https://exemple.test/a", "URL_UPDATED")).toBe("accepte");
    expect(demandes().map((d) => Object.fromEntries(d.corps))).toEqual(
      ["perso-refresh", "perso-indexing"].map((refresh_token) => ({
        client_id: "perso-id",
        client_secret: "perso-secret",
        refresh_token,
        grant_type: "refresh_token",
      })),
    );
    expect(notify).not.toHaveBeenCalled();
  });
});

describe("lecture quotidienne de la propriété", () => {
  it("passe par le compte de service", async () => {
    const f = reseau({
      api: () => Response.json({ siteEntry: [{ siteUrl: SITE, permissionLevel: "siteFullUser" }] }),
    });
    expect(await lirePropriete({ fetchImpl: f })).toEqual({
      etat: "ok",
      permissionLevel: "siteFullUser",
    });
    expect(demandes()[0]!.corps.get("assertion")).toBeTruthy();
  });
});

describe("contrôle à blanc", () => {
  const sites = (l: unknown[]) => reseau({ api: () => Response.json({ siteEntry: l }) });
  it.each([
    ["siteOwner", true, true],
    ["siteFullUser", true, false],
    ["siteUnverifiedUser", false, false],
  ])("%s", async (permissionLevel, voit, indexation) => {
    vi.stubEnv("SEO_GOOGLE_COMPTE_SERVICE_ENABLED", ""); // utilisable AVANT l'allumage
    const f = sites([{ siteUrl: SITE, permissionLevel }]);
    expect(await controlerCompteService({ fetchImpl: f })).toMatchObject({ voit, indexation });
    // Lecture seule : une demande de jeton, puis la liste des propriétés. Rien d'autre.
    expect(appels.map((a) => `${a.methode} ${a.url}`)).toEqual([
      `POST ${URL_JETON}`,
      "GET https://www.googleapis.com/webmasters/v3/sites",
    ]);
  });
  it("propriété absente, clé invalide, refus : verdict clair, sans secret ni alerte", async () => {
    const a = await controlerCompteService({ fetchImpl: sites([]) });
    const b = await controlerCompteService({
      fetchImpl: reseau({ api: () => new Response(`SENTINELLE ${EMAIL}`, { status: 403 }) }),
    });
    vi.stubEnv("GSC_SA_JSON", "{SENTINELLE");
    const c = await controlerCompteService({ fetchImpl: reseau() });
    for (const r of [a, b, c]) {
      expect(r.voit).toBe(false);
      expect(r.message.length).toBeGreaterThan(20);
    }
    expect(b.message).toContain("403");
    expect(notify).not.toHaveBeenCalled();
    sansSecret(a.message, b.message, c.message);
  });
});
