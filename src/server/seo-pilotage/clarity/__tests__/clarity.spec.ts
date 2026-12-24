// R19 : lecture de Microsoft Clarity. Faux fournisseur : aucun appel réseau réel.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { alertesClarity, SESSIONS_MIN, SEUILS_PART } from "@/server/seo-pilotage/clarity/alertes";
import { lireClarity, nettoyerChemin } from "@/server/seo-pilotage/clarity/releve";
import {
  CLE_INSTANTANE_CLARITY,
  lireAlertesClarity,
  lireClarityEcran,
  tacheClarity,
} from "@/server/seo-pilotage/clarity/tache";

const JETON = "jeton-factice-ne-pas-afficher";
const ENV = { CLARITY_LECTURE_ENABLED: "true", CLARITY_EXPORT_TOKEN: JETON };
const MAINTENANT = new Date("2027-02-15T09:47:00Z");

const ligne = (url: string, sessions: number, pct: number, evenements: number) => ({
  sessionsCount: String(sessions),
  sessionsWithMetricPercentage: pct,
  subTotal: String(evenements),
  Url: url,
});
const CORPS = [
  {
    metricName: "Traffic",
    information: [{ totalSessionCount: "900", Url: "https://axion-ia.com/fr" }],
  },
  {
    metricName: "RageClickCount",
    information: [
      ligne("https://axion-ia.com/fr/contact?email=a@b.fr#x", 30, 10, 7),
      ligne("https://www.axion-ia.com/fr/contact?utm=1", 10, 30, 5),
      ligne("https://axion-ia.com/fr/portail/emarger/abc.def", 50, 90, 90),
      ligne("https://ailleurs.example/fr/x", 50, 90, 90),
    ],
  },
  { metricName: "DeadClickCount", information: [ligne("https://axion-ia.com/fr", 100, 1, 2)] },
  { metricName: "QuickbackClick", information: [] },
  { metricName: "ScriptErrorCount", information: [ligne("https://axion-ia.com/fr", 100, 2, 3)] },
];

const reponse = (corps: unknown, status = 200) =>
  vi.fn(async (_u: string, _i: RequestInit) => new Response(JSON.stringify(corps), { status }));

function baseFactice(initial: unknown = null) {
  let valeur = initial;
  const contentGenConfig = {
    findUnique: vi.fn(async () => (valeur === null ? null : { value: valeur })),
    upsert: vi.fn(async (a: { update: { value: unknown } }) => {
      valeur = a.update.value;
    }),
  };
  return { prisma: { contentGenConfig } as never, contentGenConfig, lire: () => valeur };
}

beforeEach(() =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Promise.reject(new Error("réseau interdit"))),
  ),
);
afterEach(() => vi.unstubAllGlobals());

describe("nettoyage des adresses", () => {
  it("retire paramètres et ancre, refuse l'hôte étranger et les chemins à secret", () => {
    expect(nettoyerChemin("https://axion-ia.com/fr/contact?email=a@b.fr#x")).toBe("/fr/contact");
    expect(nettoyerChemin("https://ailleurs.example/fr")).toBeNull();
    expect(nettoyerChemin("https://axion-ia.com/fr/portail/emarger/a.b")).toBeNull();
    expect(nettoyerChemin("https://axion-ia.com/fr/avis/donner/1/j")).toBeNull();
    expect(nettoyerChemin("https://axion-ia.com/fr/x-admin-9/contacts")).toBeNull();
    expect(nettoyerChemin("pas une adresse")).toBeNull();
  });
  it("masque les segments qui ressemblent à une donnée de personne ou à un jeton", () => {
    expect(nettoyerChemin("https://axion-ia.com/fr/s/jean.dupont%40ex.fr")).toBe("/fr/s/:id");
    expect(nettoyerChemin("https://axion-ia.com/fr/q/3f2b8c1e-9a4d-4f6b-8e2a-1c5d7e9f0a1b")).toBe(
      "/fr/q/:id",
    );
    expect(nettoyerChemin("https://axion-ia.com/fr/q/Ab3dEf9hIjKlMn0pQrStUv")).toBe("/fr/q/:id");
    expect(nettoyerChemin("https://axion-ia.com/fr/t/0612345678")).toBe("/fr/t/:id");
    expect(nettoyerChemin("https://axion-ia.com/fr/blog/ia-pour-les-tpe-en-2027-le-guide")).toBe(
      "/fr/blog/ia-pour-les-tpe-en-2027-le-guide",
    );
  });
});

describe("client de l'API d'export", () => {
  it("un seul appel, adresse et jeton conformes, 3 jours, par page", async () => {
    const appel = reponse(CORPS);
    const r = await lireClarity(ENV, appel);
    expect(appel).toHaveBeenCalledTimes(1);
    const [url, init] = appel.mock.calls[0]!;
    expect(url).toBe(
      "https://www.clarity.ms/export-data/api/v1/project-live-insights?numOfDays=3&dimension1=URL",
    );
    expect((init.headers as Record<string, string>)["Authorization"]).toBe(`Bearer ${JETON}`);
    expect(r.statut).toBe("ok");
    if (r.statut !== "ok") return;
    const contact = r.pages.find((p) => p.chemin === "/fr/contact")!;
    expect(contact.rage).toEqual({ sessions: 40, touchees: 6, evenements: 12 });
    expect(contact.morts).toBeNull();
    expect(r.pages.map((p) => p.chemin).sort()).toEqual(["/fr", "/fr/contact"]);
    expect(JSON.stringify(r)).not.toMatch(/@|portail|ailleurs|jeton/);
  });
  it.each([
    [401, "jeton_refuse"],
    [403, "jeton_refuse"],
    [400, "requete_refusee"],
    [429, "quota_depasse"],
    [500, "clarity_injoignable"],
  ])("réponse %s : motif fixe %s, sans corps ni jeton", async (status, raison) => {
    const r = await lireClarity(ENV, reponse({ message: JETON }, status));
    expect(r).toEqual({ statut: "indisponible", raison });
  });
  it("panne réseau, corps illisible et format inconnu", async () => {
    const panne = vi.fn(async () => Promise.reject(new Error(JETON)));
    expect(await lireClarity(ENV, panne)).toEqual({
      statut: "indisponible",
      raison: "clarity_injoignable",
    });
    const html = vi.fn(async () => new Response("<html>"));
    expect(await lireClarity(ENV, html)).toEqual({
      statut: "indisponible",
      raison: "reponse_illisible",
    });
    const autre = [{ metricName: "RageClickCount", information: [{ inconnu: 1, Url: "x" }] }];
    expect(await lireClarity(ENV, reponse(autre))).toEqual({
      statut: "indisponible",
      raison: "format_inconnu",
    });
    expect(await lireClarity(ENV, reponse({ a: 1 }))).toEqual({
      statut: "indisponible",
      raison: "format_inconnu",
    });
  });
  it("signale une réponse tronquée à 1 000 lignes", async () => {
    const information = Array.from({ length: 1000 }, (_, i) =>
      ligne(`https://axion-ia.com/fr/p${i}`, 1, 0, 0),
    );
    const r = await lireClarity(ENV, reponse([{ metricName: "RageClickCount", information }]));
    expect(r.statut === "ok" && r.tronque).toBe(true);
  });
});

describe("tâche hebdomadaire", () => {
  it.each([
    [{}],
    [{ CLARITY_LECTURE_ENABLED: "TRUE", CLARITY_EXPORT_TOKEN: JETON }],
    [{ CLARITY_LECTURE_ENABLED: "true" }],
  ])("éteinte ou sans jeton (%o) : ni lecture, ni écriture, ni appel", async (env) => {
    const b = baseFactice();
    const appel = reponse(CORPS);
    const r = await tacheClarity({ prisma: b.prisma, env, appel, maintenant: MAINTENANT });
    expect(r.issue).toBe("saute");
    expect(appel).not.toHaveBeenCalled();
    expect(b.contentGenConfig.findUnique).not.toHaveBeenCalled();
    expect(b.contentGenConfig.upsert).not.toHaveBeenCalled();
  });
  it("écrit l'instantané, puis refuse un second passage dans la semaine", async () => {
    const b = baseFactice();
    const appel = reponse(CORPS);
    const deps = { prisma: b.prisma, env: ENV, appel };
    expect((await tacheClarity({ ...deps, maintenant: MAINTENANT })).issue).toBe("fait");
    const lendemain = new Date(MAINTENANT.getTime() + 86_400_000);
    expect(await tacheClarity({ ...deps, maintenant: lendemain })).toEqual({
      issue: "saute",
      motif: "deja_passe_cette_semaine",
    });
    expect(appel).toHaveBeenCalledTimes(1);
    const suivant = new Date(MAINTENANT.getTime() + 7 * 86_400_000);
    await tacheClarity({ ...deps, maintenant: suivant });
    expect(appel).toHaveBeenCalledTimes(2);
    expect((b.lire() as { historique: unknown[] }).historique).toHaveLength(2);
    expect(JSON.stringify(b.lire())).not.toContain(JETON);
  });
  it("quota dépassé : l'essai est noté (pas de reprise), l'ancien relevé est gardé", async () => {
    const b = baseFactice();
    await tacheClarity({
      prisma: b.prisma,
      env: ENV,
      appel: reponse(CORPS),
      maintenant: MAINTENANT,
    });
    const suivant = new Date(MAINTENANT.getTime() + 7 * 86_400_000);
    const appel = reponse({}, 429);
    const deps = { prisma: b.prisma, env: ENV, appel, maintenant: suivant };
    expect(await tacheClarity(deps)).toEqual({ issue: "saute", motif: "quota_depasse" });
    expect((await tacheClarity(deps)).issue).toBe("saute");
    expect(appel).toHaveBeenCalledTimes(1);
    const v = b.lire() as { calculeLe: string; pages: unknown[] };
    expect(v.calculeLe).toBe(MAINTENANT.toISOString());
    expect(v.pages.length).toBeGreaterThan(0);
  });
  it("écriture de l'essai impossible : aucun appel", async () => {
    const b = baseFactice();
    b.contentGenConfig.upsert.mockRejectedValue(new Error("panne"));
    const appel = reponse(CORPS);
    await expect(
      tacheClarity({ prisma: b.prisma, env: ENV, appel, maintenant: MAINTENANT }),
    ).rejects.toThrow();
    expect(appel).not.toHaveBeenCalled();
  });
});

describe("alertes et écran", () => {
  const page = (sessions: number, touchees: number) => ({
    chemin: "/fr/contact",
    rage: { sessions, touchees, evenements: touchees },
    morts: null,
    retours: null,
    erreurs: null,
  });
  it("les seuils sont écrits", () => {
    expect(SESSIONS_MIN).toBe(20);
    expect(SEUILS_PART).toEqual({ rage: 0.05, morts: 0.2, retours: 0.2, erreurs: 0.05 });
  });
  it("alerte à partir du seuil et du plancher seulement", () => {
    expect(alertesClarity([page(20, 1)])).toHaveLength(1);
    expect(alertesClarity([page(19, 19)])).toEqual([]);
    expect(alertesClarity([page(100, 4)])).toEqual([]);
    expect(alertesClarity([page(100, 5)])[0]!.quoi).toContain("/fr/contact");
  });
  it("aucune alerte ni lecture éteint ; instantané périmé ignoré", async () => {
    const b = baseFactice({ calculeLe: MAINTENANT.toISOString(), pages: [page(100, 50)] });
    expect(await lireAlertesClarity(b.prisma, MAINTENANT, {})).toEqual([]);
    expect(b.contentGenConfig.findUnique).not.toHaveBeenCalled();
    expect(await lireAlertesClarity(b.prisma, MAINTENANT, ENV)).toHaveLength(1);
    const tard = new Date(MAINTENANT.getTime() + 9 * 86_400_000);
    expect(await lireAlertesClarity(b.prisma, tard, ENV)).toEqual([]);
  });
  it("écran : vide, rempli, illisible", async () => {
    expect(await lireClarityEcran(baseFactice().prisma, MAINTENANT)).toMatchObject({
      calculeLe: null,
      pages: [],
    });
    const b = baseFactice();
    await tacheClarity({
      prisma: b.prisma,
      env: ENV,
      appel: reponse(CORPS),
      maintenant: MAINTENANT,
    });
    const e = await lireClarityEcran(b.prisma, MAINTENANT);
    expect(e?.pages[0]?.chemin).toBe("/fr/contact");
    expect(e?.perime).toBe(false);
    b.contentGenConfig.findUnique.mockRejectedValue(new Error("panne"));
    expect(await lireClarityEcran(b.prisma, MAINTENANT)).toBeNull();
    expect(CLE_INSTANTANE_CLARITY).toBe("seo:clarity");
  });
});
