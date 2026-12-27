// R19 : lecture de Microsoft Clarity. Faux fournisseur : aucun appel réseau réel.
import { readdirSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { alertesClarity, SESSIONS_MIN, SEUILS_PART } from "@/server/seo-pilotage/clarity/alertes";
import {
  estSegmentPublic,
  lireClarity,
  nettoyerChemin,
  SEGMENTS_ECARTES,
} from "@/server/seo-pilotage/clarity/releve";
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
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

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
    expect(nettoyerChemin("https://axion-ia.com/fr/blog/jean.dupont%40ex.fr")).toBe("/fr/blog/:id");
    expect(
      nettoyerChemin("https://axion-ia.com/fr/blog/3f2b8c1e-9a4d-4f6b-8e2a-1c5d7e9f0a1b"),
    ).toBe("/fr/blog/:id");
    expect(nettoyerChemin("https://axion-ia.com/fr/blog/Ab3dEf9hIjKlMn0pQrStUv")).toBe(
      "/fr/blog/:id",
    );
    expect(nettoyerChemin("https://axion-ia.com/fr/blog/0612345678")).toBe("/fr/blog/:id");
    expect(nettoyerChemin("https://axion-ia.com/fr/blog/ia-pour-les-tpe-en-2027-le-guide")).toBe(
      "/fr/blog/ia-pour-les-tpe-en-2027-le-guide",
    );
  });
  it.each([
    "espace-formateur",
    "espace-formateur/mission/abcdef",
    "espace-formateur/connexion/abcdef",
    "espace-client",
    "espace-client/acces/abcdef",
    "espace-ressources",
    "espace-ressources/connexion/abcdef",
    "verifier-attestation/abcdef",
    "mes-donnees",
  ])("écarte /fr/%s en entier", (chemin) => {
    expect(nettoyerChemin(`https://axion-ia.com/fr/${chemin}`)).toBeNull();
    expect(nettoyerChemin(`https://axion-ia.com/${chemin}`)).toBeNull();
  });
  it.each([
    "/questionnaire/1/j",
    "/apporteur/dossier/1/j",
    "/formateur/dossier/1/j",
    "/document/1/j",
  ])("écarte %s, dont l'adresse porte un jeton", (chemin) => {
    expect(nettoyerChemin(`https://axion-ia.com${chemin}`)).toBeNull();
  });
  it("écarte la console dont le préfixe ne contient pas « admin »", () => {
    vi.stubEnv("ADMIN_URL_PREFIX", "blog");
    expect(nettoyerChemin("https://axion-ia.com/fr/blog/contacts")).toBeNull();
    expect(nettoyerChemin("https://axion-ia.com/fr/contact")).toBe("/fr/contact");
  });
  it("sans ADMIN_URL_PREFIX (worker), une console inconnue est écartée quand même", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_URL_PREFIX", "");
    for (const c of ["/fr/zk7-porte/contacts", "/zk7-porte/contacts", "/fr/zk7-porte"]) {
      expect(nettoyerChemin(`https://axion-ia.com${c}`)).toBeNull();
    }
    expect(nettoyerChemin("https://axion-ia.com/fr")).toBe("/fr");
    expect(nettoyerChemin("https://axion-ia.com/")).toBe("/");
    expect(nettoyerChemin("https://axion-ia.com/fr/blog/x")).toBe("/fr/blog/x");
  });
  it("chaque rubrique du site est classée : publique ou écartée (nouvelle route : la classer)", () => {
    const rubriques = readdirSync("src/app/[locale]", { withFileTypes: true })
      .filter((d) => d.isDirectory() && !/^[(_[]/.test(d.name))
      .map((d) => d.name);
    expect(rubriques.length).toBeGreaterThan(50);
    expect(rubriques.filter((r) => estSegmentPublic(r) === SEGMENTS_ECARTES.has(r))).toEqual([]);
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
  it.each([
    ["clé d'adresse inconnue", { PageUrl: "https://axion-ia.com/fr/contact" }],
    ["adresse sans protocole", { Url: "axion-ia.com/fr/contact" }],
    ["adresse sans protocole, avec port", { Url: "axion-ia.com:443/fr/contact" }],
    ["chemin seul", { Url: "/fr/contact" }],
  ])("%s : format inconnu, jamais « aucune gêne »", async (_nom, adresse) => {
    const { Url: _retiree, ...reste } = ligne("x", 30, 50, 9);
    const information = [{ ...reste, ...adresse }];
    // Un seul bloc illisible suffit, même si un autre se lit.
    const corps = [
      { metricName: "DeadClickCount", information: [ligne("https://axion-ia.com/fr", 9, 0, 0)] },
      { metricName: "RageClickCount", information },
    ];
    expect(await lireClarity(ENV, reponse(corps))).toEqual({
      statut: "indisponible",
      raison: "format_inconnu",
    });
  });
  it("lignes lues puis toutes écartées : réponse reconnue, écarts comptés", async () => {
    const information = [
      ligne("https://ailleurs.example/fr/x", 50, 90, 90),
      ligne("https://axion-ia.com/fr/portail/emarger/a.b", 50, 90, 90),
    ];
    const r = await lireClarity(ENV, reponse([{ metricName: "RageClickCount", information }]));
    expect(r).toMatchObject({ statut: "ok", pages: [], ecartees: 2 });
  });
  it("mesure absente, vide, ou lue en partie : trois états distincts", async () => {
    const r = await lireClarity(
      ENV,
      reponse([
        { metricName: "DeadClickCount", information: [] },
        { metricName: "QuickbackClick", information: "?" },
        {
          metricName: "ScriptErrorCount",
          information: [ligne("https://axion-ia.com/fr", 100, 2, 3), { inconnu: 1 }],
        },
      ]),
    );
    expect(r).toMatchObject({
      statut: "ok",
      etats: { rage: "absente", morts: "lue", retours: "absente", erreurs: "partielle" },
    });
  });
  it("signale une réponse tronquée à 1 000 lignes", async () => {
    const information = Array.from({ length: 1000 }, (_, i) =>
      ligne(`https://axion-ia.com/fr/blog/p${i}`, 1, 0, 0),
    );
    const r = await lireClarity(ENV, reponse([{ metricName: "RageClickCount", information }]));
    expect(r.statut === "ok" && r.tronque).toBe(true);
    expect(r.statut === "ok" && r.etats.rage).toBe("partielle");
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
  it("adresse non reconnue : le dernier bon relevé et l'historique restent", async () => {
    const b = baseFactice();
    const deps = { prisma: b.prisma, env: ENV };
    await tacheClarity({ ...deps, appel: reponse(CORPS), maintenant: MAINTENANT });
    const avant = b.lire() as object;
    const suivant = new Date(MAINTENANT.getTime() + 7 * 86_400_000);
    const corps = JSON.parse(JSON.stringify(CORPS).replaceAll('"Url"', '"PageUrl"'));
    expect(await tacheClarity({ ...deps, appel: reponse(corps), maintenant: suivant })).toEqual({
      issue: "saute",
      motif: "format_inconnu",
    });
    expect(b.lire()).toEqual({ ...avant, essaiLe: suivant.toISOString() });
  });
  it("mesure absente : null dans l'historique, dite, et le dernier relevé complet gardé", async () => {
    const b = baseFactice();
    const deps = { prisma: b.prisma, env: ENV };
    const lundi = (n: number) => new Date(MAINTENANT.getTime() + n * 7 * 86_400_000);
    const complet = await tacheClarity({ ...deps, appel: reponse(CORPS), maintenant: lundi(0) });
    expect(complet).toMatchObject({ issue: "fait", absentes: [] });
    const partiel = CORPS.filter((c) => c.metricName !== "RageClickCount");
    for (const n of [1, 2]) {
      expect(
        await tacheClarity({ ...deps, appel: reponse(partiel), maintenant: lundi(n) }),
      ).toMatchObject({ issue: "fait", absentes: ["rage"] });
      const e = await lireClarityEcran(b.prisma, lundi(n));
      expect(e?.historique.at(-1)).toMatchObject({ rage: null, retours: 0, erreurs: 3 });
      expect(e?.etats.rage).toBe("absente");
      expect(e?.dernierComplet?.calculeLe).toBe(lundi(0).toISOString());
      expect(e?.dernierComplet?.pages[0]?.chemin).toBe("/fr/contact");
    }
    await tacheClarity({ ...deps, appel: reponse(CORPS), maintenant: lundi(3) });
    expect((await lireClarityEcran(b.prisma, lundi(3)))?.dernierComplet).toBeNull();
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
