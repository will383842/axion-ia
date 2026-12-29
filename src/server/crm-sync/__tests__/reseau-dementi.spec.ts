// Le balayage qui envoie au CRM les démentis de présentation. Base et réseau doublés. Aucune donnée
// réelle.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  type Ligne = Record<string, unknown>;
  const etat = {
    dementis: [] as Ligne[],
    presentations: [] as Ligne[],
    declarations: [] as Ligne[],
    photos: [] as Ligne[],
    ecartes: new Set<string>(),
    essais: new Set<string>(),
    lectures: 0,
    erreur: null as unknown,
  };

  function vrai(valeur: unknown, filtre: unknown): boolean {
    if (filtre instanceof Date)
      return valeur instanceof Date && valeur.getTime() === filtre.getTime();
    if (filtre === null || typeof filtre !== "object") return valeur === filtre;
    const f = filtre as Record<string, unknown>;
    if ("not" in f) return valeur !== f["not"];
    if ("in" in f) return (f["in"] as unknown[]).includes(valeur);
    if ("gt" in f) return (valeur as string) > (f["gt"] as string);
    // Relation (`apporteur: { … }`).
    return correspond(valeur as Ligne, f);
  }
  function correspond(l: Ligne, where: Ligne): boolean {
    return Object.entries(where).every(([cle, filtre]) =>
      cle === "OR"
        ? (filtre as Ligne[]).some((f) => correspond(l, f))
        : vrai(l[cle] ?? null, filtre),
    );
  }
  function lire(table: Ligne[], a: Ligne, cle: string): Ligne[] {
    etat.lectures += 1;
    if (etat.erreur) throw etat.erreur;
    const select = a["select"] as Record<string, unknown>;
    return table
      .filter((l) => correspond(l, (a["where"] ?? {}) as Ligne))
      .sort((x, y) => String(x[cle]).localeCompare(String(y[cle])))
      .slice(0, (a["take"] as number | undefined) ?? Infinity)
      .map((l) => Object.fromEntries(Object.keys(select).map((k) => [k, l[k] ?? null])));
  }

  // Aucune autre méthode : un `create`, `upsert`, `update` ou `delete` lèverait.
  const prisma = {
    crmReseauDementi: {
      findMany: vi.fn(async (a: Ligne) => lire(etat.dementis, a, "presentationId")),
      updateMany: vi.fn(async (a: { where: Ligne; data: Ligne }) => {
        const touchees = etat.dementis.filter((d) => correspond(d, a.where));
        for (const d of touchees) {
          for (const [cle, v] of Object.entries(a.data)) {
            const ajout = (v as { increment?: number } | null)?.increment;
            d[cle] = ajout ? (d[cle] as number) + ajout : v;
          }
        }
        return { count: touchees.length };
      }),
    },
    presentationEntreprise: {
      findMany: vi.fn(async (a: Ligne) => lire(etat.presentations, a, "id")),
    },
    crmReseauDeclarationSynchro: {
      findMany: vi.fn(async (a: Ligne) => lire(etat.declarations, a, "presentationId")),
    },
    apporteurReseau: {
      // Contresigné avant toute émission : la fiche est « connue active » (ADR 0051 § m).
      findMany: vi.fn(async (a: { where: { id: { in: string[] } } }) =>
        a.where.id.in.map((id) => ({
          id,
          signeParSocieteAt: new Date("2026-01-01T00:00:00.000Z"),
        })),
      ),
    },
    crmReseauSynchro: {
      findMany: vi.fn(async (a: Ligne) => lire(etat.photos, a, "apporteurId")),
    },
  };
  return { etat, prisma, alerte: vi.fn(async (_: unknown) => undefined) };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("../alerts", () => ({ alertCrmSync: h.alerte }));
vi.mock("../reseau-apporteur", async () => {
  class OppositionsIllisibles extends Error {}
  return {
    OppositionsIllisibles,
    lireEcartes: vi.fn(async () => h.etat.ecartes),
    lireBorne: async (r: Response) => r.text(),
  };
});
vi.mock("@/features/apporteurs-reseau/dossiers-essai-lecture", () => ({
  idsApporteursHorsEssai: vi.fn(
    async (ids: string[]) => new Set(ids.filter((i) => !h.etat.essais.has(i))),
  ),
}));

import { idsApporteursHorsEssai } from "@/features/apporteurs-reseau/dossiers-essai-lecture";

import { configReseauDementi } from "../config";
import { OppositionsIllisibles, lireEcartes } from "../reseau-apporteur";
import {
  BUDGET_DEMENTIS_MS,
  DELAI_ENVOI_DEMENTI_MS,
  PLAFOND_DEMENTIS,
  balayerDementisReseau,
} from "../reseau-dementi";
import { CHEMIN_RESEAU_DEMENTI, signatureReseau } from "../reseau-signature";

const SECRET = "x".repeat(40);
const BASE = "https://crm.exemple.invalid/api/internal/partners/v1/";
const T0 = new Date("2027-01-05T12:00:00.000Z");
const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
const JOUR = 24 * HEURE;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const appId = (n: number) => `11111111-0000-4000-8000-${String(n).padStart(12, "0")}`;

function cas(n: number, x: { dementi?: object; presentation?: object; apporteur?: object } = {}) {
  h.etat.dementis.push({
    presentationId: id(n),
    dementiPar: "entreprise",
    saisiLe: T0,
    confirmeLe: T0,
    emisLe: null,
    acquitteLe: null,
    resultat: null,
    refuseLe: null,
    dernierCode: null,
    dernierEssaiLe: null,
    essais: 0,
    ...x.dementi,
  });
  h.etat.presentations.push({
    id: id(n),
    apporteurId: appId(n),
    siren: "111111111",
    statut: "dementie",
    apporteur: {
      siren: "222222222",
      statut: "signe",
      signeParApporteurAt: T0,
      signeParSocieteAt: T0,
      contratSigneCle: "cle",
      ...x.apporteur,
    },
    ...x.presentation,
  });
  h.etat.declarations.push({ presentationId: id(n), emisLe: T0, refuseLe: null });
  h.etat.photos.push({ apporteurId: appId(n), emisLe: T0, acquitteLe: T0, refuseLe: null });
}

const json = (status: number, corps: unknown) => new Response(JSON.stringify(corps), { status });
const ok = (resultat = "presentation_dementie") => json(200, { ok: true, resultat });
const inconnue = () => json(422, { erreur: "declaration_inconnue" });
const statut = (s: number) => new Response("", { status: s });

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const corpsBrut = (i: number) => fetchMock.mock.calls[i]![1].body as string;
const corps = (i: number) => JSON.parse(corpsBrut(i)) as Record<string, string>;
const entetes = (i: number) => fetchMock.mock.calls[i]![1].headers as Record<string, string>;
const envoyees = () => fetchMock.mock.calls.map((_c, i) => corps(i)["declaration_ref"]);
const ref = (n: number) => `site:presentation:${id(n)}`;
const ligne = (n = 1) => h.etat.dementis.find((d) => d["presentationId"] === id(n))!;
const natures = () => h.alerte.mock.calls.map(([a]) => (a as { nature?: string }).nature);

function passage(decalage = 0) {
  const maintenant = new Date(T0.getTime() + decalage);
  vi.setSystemTime(maintenant);
  return balayerDementisReseau(maintenant);
}

let journaux: ReturnType<typeof vi.spyOn>[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  h.etat.dementis = [];
  h.etat.presentations = [];
  h.etat.declarations = [];
  h.etat.photos = [];
  h.etat.ecartes = new Set();
  h.etat.essais = new Set();
  h.etat.lectures = 0;
  h.etat.erreur = null;
  h.alerte.mockClear();
  h.prisma.crmReseauDementi.updateMany.mockClear();
  fetchMock.mockReset().mockImplementation(async () => ok());
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_DECLARATIONS_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_DEMENTIS_ENABLED", "true");
  vi.stubEnv("CRM_RESEAU_URL", `${BASE}reseau-apporteur-synchro`);
  vi.stubEnv("CRM_RESEAU_KID", "kid-1");
  vi.stubEnv("CRM_RESEAU_SECRET", SECRET);
  journaux = (["log", "info", "warn", "error"] as const).map((m) =>
    vi.spyOn(console, m).mockImplementation(() => undefined),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("drapeaux et configuration", () => {
  it.each([
    "CRM_SYNC_ENABLED",
    "CRM_SYNC_RESEAU_ENABLED",
    "CRM_SYNC_RESEAU_DECLARATIONS_ENABLED",
    "CRM_SYNC_RESEAU_DEMENTIS_ENABLED",
  ])("%s fermé : aucune requête, ni base ni réseau", async (cle) => {
    cas(1);
    vi.stubEnv(cle, "false");
    await passage();
    expect(h.etat.lectures).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.prisma.crmReseauDementi.updateMany).not.toHaveBeenCalled();
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("l'URL est celle de la photo, dernier segment remplacé", () => {
    expect(configReseauDementi()?.url).toBe(`${BASE}reseau-apporteur-dementi`);
  });

  it("configuration absente : une alerte, zéro lecture", async () => {
    cas(1);
    vi.stubEnv("CRM_RESEAU_SECRET", "");
    expect((await passage()).arret).toBe("configuration");
    expect(h.etat.lectures).toBe(0);
    expect(natures()).toEqual(["dementis_configuration"]);
  });
});

describe("l'envoi", () => {
  it("corps fermé, clé site-rdm, signature sur la route des démentis, acquitté une fois", async () => {
    cas(1);
    expect(await passage()).toMatchObject({ envoyes: 1, acquittes: 1, arret: null });
    expect(fetchMock.mock.calls[0]![0]).toBe(`${BASE}reseau-apporteur-dementi`);
    expect(fetchMock.mock.calls[0]![1].redirect).toBe("error");
    expect(corps(0)).toEqual({
      apporteur_ref: `site:apporteur:${appId(1)}`,
      declaration_ref: ref(1),
      dementi_par: "entreprise",
      emis_le: "2027-01-05T12:00:00Z",
    });
    const e = entetes(0);
    expect(e["Idempotency-Key"]).toMatch(new RegExp(`^site-rdm:${id(1)}:[0-9a-f]{32}$`));
    expect(e["X-Partners-Signature"]).toBe(
      signatureReseau(
        SECRET,
        e["X-Partners-Timestamp"]!,
        e["Idempotency-Key"]!,
        corpsBrut(0),
        CHEMIN_RESEAU_DEMENTI,
      ),
    );
    expect(ligne()).toMatchObject({ resultat: "acquitte", essais: 1, emisLe: T0 });
    expect(ligne()["acquitteLe"]).toBeInstanceOf(Date);
    await passage(30 * JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("emis_le est figé en base AVANT le premier essai", async () => {
    cas(1);
    fetchMock.mockImplementation(async () => {
      expect(ligne()).toMatchObject({ emisLe: T0, essais: 1 });
      return ok();
    });
    expect((await passage()).acquittes).toBe(1);
  });

  it("délai dépassé puis rejeu `deja_dementie` : acquitté, corps et clé identiques", async () => {
    cas(1);
    fetchMock.mockRejectedValueOnce(Object.assign(new Error("x"), { name: "TimeoutError" }));
    expect((await passage()).arret).toBe("delai");
    expect(ligne()["acquitteLe"]).toBeNull();
    fetchMock.mockImplementation(async () => ok("deja_dementie"));
    expect((await passage(HEURE)).acquittes).toBe(1);
    expect(corpsBrut(1)).toBe(corpsBrut(0));
    expect(entetes(1)["Idempotency-Key"]).toBe(entetes(0)["Idempotency-Key"]);
    // L'horodatage de signature, lui, est à l'heure réelle.
    expect(Number(entetes(1)["X-Partners-Timestamp"])).toBe(
      Number(entetes(0)["X-Partners-Timestamp"]) + HEURE / 1000,
    );
  });

  it("503 : arrêt du passage, puis reprise avec la même clé", async () => {
    cas(1);
    cas(2);
    fetchMock.mockImplementationOnce(async () => statut(503));
    expect(await passage()).toMatchObject({ envoyes: 1, arret: "503" });
    expect(natures()).toEqual(["dementis_canal"]);
    expect((await passage(15 * MINUTE)).acquittes).toBe(2);
    // La jamais essayée passe devant la reprise.
    expect(envoyees()).toEqual([ref(1), ref(2), ref(1)]);
    expect(entetes(2)["Idempotency-Key"]).toBe(entetes(0)["Idempotency-Key"]);
  });

  it.each([401, 404, 429])("%i : arrêt du passage", async (s) => {
    cas(1);
    cas(2);
    fetchMock.mockImplementation(async () => statut(s));
    expect((await passage()).arret).toBe(String(s));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["409", () => statut(409)],
    ["422", () => json(422, { erreur: "autre" })],
  ])("%s : figé, alerté, et les suivants partent", async (code, reponse) => {
    cas(1);
    cas(2);
    fetchMock.mockImplementationOnce(async () => reponse());
    expect(await passage()).toMatchObject({ envoyes: 2, figes: 1, acquittes: 1, arret: null });
    expect(ligne()).toMatchObject({ dernierCode: code, acquitteLe: null });
    expect(ligne()["refuseLe"]).toBeInstanceOf(Date);
    expect(natures()).toEqual(["dementi_fige"]);
    await passage(30 * JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("declaration_inconnue : même clé après 24 h seulement, puis acquitté", async () => {
    cas(1);
    cas(2);
    fetchMock.mockImplementationOnce(async () => inconnue());
    expect(await passage()).toMatchObject({ enAttente: 1, acquittes: 1, arret: null });
    expect(ligne()["refuseLe"]).toBeNull();
    await passage(JOUR - MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((await passage(JOUR)).acquittes).toBe(1);
    expect(corpsBrut(2)).toBe(corpsBrut(0));
    expect(entetes(2)["Idempotency-Key"]).toBe(entetes(0)["Idempotency-Key"]);
  });

  it("declaration_inconnue plus de 14 jours après emis_le : figé sur la réponse, pas avant", async () => {
    cas(1);
    fetchMock.mockImplementation(async () => inconnue());
    await passage();
    await passage(14 * JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    h.alerte.mockClear();
    // Passé le délai, l'attente de 24 h vaut toujours : ni envoi, ni figement.
    expect(await passage(14 * JOUR + 1)).toMatchObject({ expires: 0, envoyes: 0 });
    expect(ligne()["refuseLe"]).toBeNull();
    expect(await passage(15 * JOUR)).toMatchObject({ expires: 1, envoyes: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(ligne()).toMatchObject({ resultat: "delai_depasse" });
    expect(ligne()["refuseLe"]).toBeInstanceOf(Date);
    expect(natures()).toEqual(["dementi_delai"]);
  });

  it.each([
    ["2xx : acquitté", () => ok(), { acquittes: 1, expires: 0 }, "acquitte"],
    ["encore inconnu : figé", inconnue, { acquittes: 0, expires: 1 }, "delai_depasse"],
  ])(
    "essayé une fois, inconnu, éteint plus de 14 jours : un nouvel essai part ; %s, sans boucle",
    async (_nom, reponse, bilan, resultat) => {
      cas(1);
      fetchMock.mockImplementationOnce(async () => inconnue());
      await passage();
      vi.stubEnv("CRM_SYNC_RESEAU_DEMENTIS_ENABLED", "false");
      await passage(10 * JOUR);
      vi.stubEnv("CRM_SYNC_RESEAU_DEMENTIS_ENABLED", "true");
      fetchMock.mockImplementation(async () => reponse());
      expect(await passage(30 * JOUR)).toMatchObject({ envoyes: 1, ...bilan });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(corpsBrut(1)).toBe(corpsBrut(0));
      expect(ligne()).toMatchObject({ resultat, essais: 2 });
      await passage(31 * JOUR);
      await passage(60 * JOUR);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    },
  );

  it("jamais essayé, envoi resté éteint plus de 14 jours : il part", async () => {
    cas(1);
    vi.stubEnv("CRM_SYNC_RESEAU_DEMENTIS_ENABLED", "false");
    await passage();
    vi.stubEnv("CRM_SYNC_RESEAU_DEMENTIS_ENABLED", "true");
    expect(await passage(30 * JOUR)).toMatchObject({ acquittes: 1, expires: 0 });
  });

  it("declaration_inconnue reçue après les 14 jours : figé aussitôt", async () => {
    cas(1, { dementi: { emisLe: T0, dernierCode: "503", essais: 3 } });
    fetchMock.mockImplementation(async () => inconnue());
    expect(await passage(15 * JOUR)).toMatchObject({ envoyes: 1, expires: 1, enAttente: 0 });
    expect(ligne()["refuseLe"]).toBeInstanceOf(Date);
  });

  it("200 inattendu : non acquitté, alerté, les suivants partent", async () => {
    cas(1);
    cas(2);
    fetchMock.mockImplementationOnce(async () => ok("autre"));
    expect(await passage()).toMatchObject({ inattendus: 1, acquittes: 1 });
    expect(ligne()).toMatchObject({ acquitteLe: null, refuseLe: null });
    expect(natures()).toEqual(["dementi_inattendu"]);
  });
});

describe.each(["declaration_inconnue", "apporteur_inconnu", "apporteur_inactif"])(
  "422 « %s » : attente",
  (code) => {
    const refus = () => json(422, { erreur: code });

    it("même corps et même clé après 24 h, puis acquitté", async () => {
      cas(1);
      fetchMock.mockImplementationOnce(async () => refus());
      expect(await passage()).toMatchObject({ enAttente: 1, figes: 0, arret: null });
      expect(ligne()).toMatchObject({ dernierCode: code, refuseLe: null });
      expect(natures()).toEqual([]);
      await passage(JOUR - MINUTE);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect((await passage(JOUR)).acquittes).toBe(1);
      expect(corpsBrut(1)).toBe(corpsBrut(0));
      expect(entetes(1)["Idempotency-Key"]).toBe(entetes(0)["Idempotency-Key"]);
    });

    it("un arrêt du canal garde le code et l'attente", async () => {
      cas(1);
      fetchMock.mockImplementationOnce(async () => refus());
      await passage();
      fetchMock.mockImplementationOnce(async () => statut(503));
      expect((await passage(JOUR)).arret).toBe("503");
      expect(ligne()).toMatchObject({ dernierCode: code, refuseLe: null });
      await passage(JOUR + HEURE);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("plus de 14 jours après emis_le : figé, alerté avec un libellé vrai", async () => {
      cas(1);
      fetchMock.mockImplementation(async () => refus());
      await passage();
      expect(await passage(15 * JOUR)).toMatchObject({ expires: 1, envoyes: 1 });
      expect(ligne()).toMatchObject({ dernierCode: code, resultat: "delai_depasse" });
      expect(ligne()["refuseLe"]).toBeInstanceOf(Date);
      expect(h.alerte).toHaveBeenLastCalledWith(
        expect.objectContaining({
          nature: "dementi_delai",
          detail: "démentis figés (refusés plus de 14 jours après le premier envoi) : 1",
        }),
      );
    });
  },
);

describe("attente avant un nouvel essai", () => {
  it("503 sur une ligne inconnue : le code et l'attente sont gardés, l'alerte porte le 503", async () => {
    cas(1);
    fetchMock.mockImplementationOnce(async () => inconnue());
    await passage();
    fetchMock.mockImplementationOnce(async () => statut(503));
    expect((await passage(JOUR + 1)).arret).toBe("503");
    expect(ligne()).toMatchObject({ dernierCode: "declaration_inconnue", refuseLe: null });
    expect(h.alerte).toHaveBeenLastCalledWith(
      expect.objectContaining({ nature: "dementis_canal", detail: "503" }),
    );
    await passage(JOUR + HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("200 inattendu : renvoyé après 24 h seulement, sans expiration à 14 jours", async () => {
    cas(1);
    fetchMock.mockImplementation(async () => ok("autre"));
    await passage();
    await passage(JOUR - MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((await passage(JOUR)).inattendus).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await passage(20 * JOUR)).toMatchObject({ envoyes: 1, expires: 0 });
    expect(ligne()["refuseLe"]).toBeNull();
  });

  it("503 sur une ligne inattendue : le code est gardé", async () => {
    cas(1);
    fetchMock.mockImplementationOnce(async () => ok("autre"));
    await passage();
    fetchMock.mockImplementationOnce(async () => statut(503));
    expect((await passage(JOUR)).arret).toBe("503");
    expect(ligne()["dernierCode"]).toBe("200_inattendu");
    await passage(JOUR + HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("qui ne part pas", () => {
  async function rien() {
    const bilan = await passage();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.prisma.crmReseauDementi.updateMany).not.toHaveBeenCalled();
    return bilan;
  }

  it("saisie non confirmée sur une présentation démentie : anomalie, jamais envoyée", async () => {
    cas(1, { dementi: { confirmeLe: null } });
    expect((await rien()).anomalies).toBe(1);
    expect(natures()).toEqual(["dementi_anomalie"]);
  });

  it("saisie non confirmée, présentation non démentie : rien du tout", async () => {
    cas(1, { dementi: { confirmeLe: null }, presentation: { statut: "reservee" } });
    expect((await rien()).anomalies).toBe(0);
  });

  it("déclaration jamais tentée, absente ou refusée : rien", async () => {
    cas(1);
    cas(2);
    cas(3);
    h.etat.declarations = [
      { presentationId: id(1), emisLe: null, refuseLe: null },
      { presentationId: id(3), emisLe: T0, refuseLe: T0 },
    ];
    await rien();
  });

  it("manquement ou appel non retenu (démentie, déclarée, SANS ligne de démenti) : rien", async () => {
    cas(1);
    h.etat.dementis = [];
    expect((await rien()).anomalies).toBe(0);
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it.each([
    ["présentation plus démentie", () => cas(1, { presentation: { statut: "confirmee" } })],
    ["apporteur résilié", () => cas(1, { apporteur: { statut: "resilie" } })],
    ["non contresigné", () => cas(1, { apporteur: { signeParSocieteAt: null } })],
    ["contrat absent", () => cas(1, { apporteur: { contratSigneCle: null } })],
    ["sa propre entreprise", () => cas(1, { apporteur: { siren: "111111111" } })],
    ["photo jamais acquittée", () => (cas(1), (h.etat.photos[0]!["acquitteLe"] = null))],
    ["photo refusée", () => (cas(1), (h.etat.photos[0]!["refuseLe"] = T0))],
    [
      "photo ignorée sans accord antérieur",
      () => {
        cas(1);
        Object.assign(h.etat.photos[0]!, {
          acquitteLe: null,
          refuseLe: T0,
          dernierCode: "200_ignore",
        });
      },
    ],
    [
      "photo accusée avant la contresignature",
      () => (cas(1), (h.etat.photos[0]!["emisLe"] = new Date("2025-12-31T00:00:00.000Z"))),
    ],
    ["effacement demandé", () => (cas(1), h.etat.ecartes.add(appId(1)))],
    ["dossier d'essai", () => (cas(1), h.etat.essais.add(appId(1)))],
    ["déjà acquitté", () => cas(1, { dementi: { acquitteLe: T0 } })],
    ["déjà refusé", () => cas(1, { dementi: { refuseLe: T0 } })],
  ])("%s : rien", async (_nom, semer) => {
    semer();
    await rien();
  });

  it("photo acquittée puis ignorée : le CRM connaît la fiche, le démenti part", async () => {
    cas(1);
    Object.assign(h.etat.photos[0]!, { refuseLe: T0, dernierCode: "200_ignore" });
    expect((await passage()).envoyes).toBe(1);
    expect(envoyees()).toEqual([ref(1)]);
  });

  it("auteur illisible : anomalie, rien", async () => {
    cas(1, { dementi: { dementiPar: "?" } });
    expect((await rien()).anomalies).toBe(1);
  });

  it("statut changé juste avant l'envoi : rien", async () => {
    cas(1);
    cas(2);
    fetchMock.mockImplementationOnce(async () => {
      h.etat.presentations.find((p) => p["id"] === id(2))!["statut"] = "confirmee";
      return ok();
    });
    expect((await passage()).envoyes).toBe(1);
    expect(envoyees()).toEqual([ref(1)]);
    expect(ligne(2)).toMatchObject({ emisLe: null, essais: 0 });
  });

  it("deux passages simultanés : un seul envoi", async () => {
    cas(1);
    vi.setSystemTime(T0);
    await Promise.all([balayerDementisReseau(T0), balayerDementisReseau(T0)]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("démentis confirmés bloqués : comptés et alertés, jamais envoyés", () => {
  const LIBELLE =
    "démentis confirmés non aboutis (déclaration refusée ou apporteur sorti du réseau)";
  const declaration = (n: number) =>
    h.etat.declarations.find((d) => d["presentationId"] === id(n))!;
  /** Cas 1 : la déclaration de la présentation est refusée. */
  const refusee = (n: number, x: Parameters<typeof cas>[1] = {}) => {
    cas(n, x);
    declaration(n)["refuseLe"] = T0;
  };
  const sorti = { statut: "resilie" };

  async function compte(nombre: number) {
    const bilan = await passage();
    expect(bilan.bloques).toBe(nombre);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.prisma.crmReseauDementi.updateMany).not.toHaveBeenCalled();
    return bilan;
  }

  it.each([
    ["déclaration refusée", () => refusee(1)],
    [
      "déclaration refusée sans émission notée",
      () => (refusee(1), (declaration(1)["emisLe"] = null)),
    ],
    ["apporteur résilié", () => cas(1, { apporteur: sorti })],
    [
      "signature de l'apporteur absente",
      () => cas(1, { apporteur: { signeParApporteurAt: null } }),
    ],
    ["non contresigné", () => cas(1, { apporteur: { signeParSocieteAt: null } })],
    ["contrat absent", () => cas(1, { apporteur: { contratSigneCle: null } })],
    ["les deux motifs à la fois : une seule fois", () => refusee(1, { apporteur: sorti })],
  ])("%s : compté", async (_nom, semer) => {
    semer();
    await compte(1);
    expect(h.alerte).toHaveBeenCalledTimes(1);
    expect(h.alerte).toHaveBeenCalledWith({
      kind: "reseau_refus",
      nature: "dementi_bloque_1",
      count: 1,
      detail: `${LIBELLE} : 1`,
      parMois: true,
    });
  });

  // Chaque écart voulu, posé sur une ligne qui serait sinon comptée, pour les deux motifs.
  describe.each([
    ["déclaration refusée", (x?: Parameters<typeof cas>[1]) => refusee(1, x)],
    [
      "apporteur sorti",
      (x: Parameters<typeof cas>[1] = {}) =>
        cas(1, { ...x, apporteur: { ...sorti, ...x.apporteur } }),
    ],
  ])("écarts voulus, %s", (_motif, semer) => {
    it.each([
      ["présentation plus démentie", () => semer({ presentation: { statut: "confirmee" } })],
      ["sa propre entreprise", () => semer({ apporteur: { siren: "111111111" } })],
      ["opposition", () => (semer(), h.etat.ecartes.add(appId(1)))],
      ["dossier d'essai", () => (semer(), h.etat.essais.add(appId(1)))],
      ["photo pas encore connue du CRM", () => (semer(), (h.etat.photos[0]!["acquitteLe"] = null))],
      ["ligne acquittée", () => semer({ dementi: { acquitteLe: T0 } })],
      ["ligne refusée", () => semer({ dementi: { refuseLe: T0 } })],
    ])("%s : non compté", async (_nom, poser) => {
      poser();
      await compte(0);
      expect(h.alerte).not.toHaveBeenCalled();
    });
  });

  it.each([
    ["absente", () => (h.etat.declarations = [])],
    ["pas encore émise", () => (declaration(1)["emisLe"] = null)],
  ])(
    "déclaration %s, apporteur sorti : rien à démentir côté CRM, non compté",
    async (_nom, poser) => {
      cas(1, { apporteur: sorti });
      poser();
      await compte(0);
      expect(h.alerte).not.toHaveBeenCalled();
    },
  );

  it("saisie non confirmée sur une ligne bloquée : anomalie seulement", async () => {
    refusee(1, { dementi: { confirmeLe: null } });
    expect((await compte(0)).anomalies).toBe(1);
    expect(natures()).toEqual(["dementi_anomalie"]);
  });

  it("une ligne bloquée n'empêche pas les autres de partir, et n'est ni envoyée ni modifiée", async () => {
    refusee(1);
    cas(2, { apporteur: sorti });
    cas(3);
    const avant = [{ ...ligne(1) }, { ...ligne(2) }];
    expect(await passage()).toMatchObject({ bloques: 2, envoyes: 1, acquittes: 1 });
    expect(envoyees()).toEqual([ref(3)]);
    expect([ligne(1), ligne(2)]).toEqual(avant);
    expect(h.alerte).toHaveBeenCalledTimes(1);
    expect(h.alerte).toHaveBeenCalledWith(
      expect.objectContaining({
        nature: "dementi_bloque_2",
        count: 2,
        detail: `${LIBELLE} : 2`,
        parMois: true,
      }),
    );
  });

  it("compté une seule fois par passage, sans recompte à la vérification avant envoi", async () => {
    refusee(1);
    cas(2);
    cas(3);
    expect(await passage()).toMatchObject({ bloques: 1, envoyes: 2 });
  });

  it("au-delà d'une page : toutes les lignes bloquées sont comptées", async () => {
    for (let n = 1; n <= 501; n += 1) refusee(n);
    await compte(501);
  });

  it("rien de bloqué ni à envoyer : ni oppositions ni essais lus", async () => {
    vi.mocked(lireEcartes).mockClear();
    vi.mocked(idsApporteursHorsEssai).mockClear();
    cas(1, { apporteur: sorti });
    h.etat.declarations = [];
    await compte(0);
    expect(lireEcartes).not.toHaveBeenCalled();
    expect(idsApporteursHorsEssai).not.toHaveBeenCalled();
  });

  it("oppositions illisibles : passage arrêté comme avant", async () => {
    vi.mocked(lireEcartes).mockRejectedValueOnce(new OppositionsIllisibles());
    refusee(1);
    expect((await compte(0)).arret).toBe("oppositions_illisibles");
    expect(natures()).toEqual(["dementis_oppositions"]);
  });

  it("comptage en échec : le démenti envoyable part quand même", async () => {
    refusee(1, { apporteur: sorti });
    cas(2);
    // La première lecture des oppositions (sélection) réussit, celle du comptage échoue.
    vi.mocked(lireEcartes)
      .mockResolvedValueOnce(new Set())
      .mockRejectedValueOnce(Object.assign(new Error("detail-brut"), { code: "P1001" }));
    expect(await passage()).toMatchObject({ bloques: 0, envoyes: 1, acquittes: 1, arret: null });
    expect(envoyees()).toEqual([ref(2)]);
    const sorties = JSON.stringify(journaux.map((j) => j.mock.calls));
    expect(sorties).toContain("P1001");
    expect(sorties).not.toContain("detail-brut");
  });

  it("interrupteur éteint : aucune lecture, rien de compté", async () => {
    refusee(1);
    vi.stubEnv("CRM_SYNC_RESEAU_DEMENTIS_ENABLED", "false");
    expect((await passage()).bloques).toBe(0);
    expect(h.etat.lectures).toBe(0);
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("ni identifiant ni SIREN dans l'alerte et les journaux", async () => {
    refusee(1);
    await passage();
    const sorties = JSON.stringify([h.alerte.mock.calls, journaux.map((j) => j.mock.calls)]);
    for (const interdit of [id(1), appId(1), "111111111", "222222222"])
      expect(sorties).not.toContain(interdit);
  });
});

describe("plafond, budget, base, journaux", () => {
  it("plafond par passage, puis le reste au suivant", async () => {
    for (let n = 1; n <= PLAFOND_DEMENTIS + 3; n += 1) cas(n);
    expect((await passage()).envoyes).toBe(PLAFOND_DEMENTIS);
    expect((await passage(15 * MINUTE)).envoyes).toBe(3);
  });

  it("des lignes toujours inattendues ne bloquent pas les nouvelles", async () => {
    for (let n = 1; n <= PLAFOND_DEMENTIS; n += 1) cas(n);
    fetchMock.mockImplementation(async () => ok("autre"));
    await passage();
    cas(99);
    fetchMock.mockClear();
    await passage(15 * MINUTE);
    expect(envoyees()[0]).toBe(ref(99));
  });

  it("les reprises gardent leur part du plafond", async () => {
    cas(90, { dementi: { emisLe: T0, dernierEssaiLe: T0, dernierCode: "503", essais: 1 } });
    for (let n = 1; n <= PLAFOND_DEMENTIS + 5; n += 1) cas(n);
    await passage(HEURE);
    expect(envoyees()).toContain(ref(90));
  });

  it("entre reprises, le dernier essai le plus ancien d'abord", async () => {
    const reprise = (dernierEssaiLe: Date) => ({ emisLe: T0, dernierEssaiLe, essais: 1 });
    cas(1, { dementi: reprise(T0) });
    cas(2, { dementi: reprise(new Date(T0.getTime() - HEURE)) });
    await passage(HEURE);
    expect(envoyees()).toEqual([ref(2), ref(1)]);
  });

  it("budget de temps : aucun envoi ne commence s'il peut le dépasser", async () => {
    cas(1);
    cas(2);
    fetchMock.mockImplementation(async () => {
      vi.setSystemTime(Date.now() + BUDGET_DEMENTIS_MS - DELAI_ENVOI_DEMENTI_MS + 1);
      return ok();
    });
    expect((await passage()).envoyes).toBe(1);
  });

  it("une préparation lente ne mange pas le budget des envois", async () => {
    cas(1);
    h.prisma.crmReseauDementi.findMany.mockImplementationOnce(async () => {
      vi.setSystemTime(Date.now() + BUDGET_DEMENTIS_MS);
      return h.etat.dementis.map((d) => ({ ...d }));
    });
    expect((await passage()).envoyes).toBe(1);
  });

  it("plus de 500 lignes candidates : la pagination les lit toutes", async () => {
    const enAttente = { dernierCode: "declaration_inconnue", emisLe: T0, dernierEssaiLe: T0 };
    for (let n = 1; n <= 500; n += 1) cas(n, { dementi: enAttente });
    cas(501, { dementi: { confirmeLe: null } });
    cas(502);
    expect(await passage(HEURE)).toMatchObject({ envoyes: 1, anomalies: 1 });
    expect(envoyees()).toEqual([ref(502)]);
  });

  it.each(["P2021", "P2022"])("%s : sortie propre, sans alerte", async (code) => {
    h.etat.erreur = Object.assign(new Error("x"), { code });
    expect((await passage()).arret).toBe("table_absente");
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("base en erreur : ne lève pas, alerte avec le code seul", async () => {
    h.etat.erreur = new Error(`secret ${SECRET}`);
    expect((await passage()).arret).toBe("erreur_interne");
    expect(natures()).toEqual(["dementis_erreur"]);
  });

  it("journaux et alertes : aucun identifiant, aucun secret", async () => {
    cas(1);
    cas(2, { dementi: { confirmeLe: null } });
    cas(3);
    fetchMock.mockImplementationOnce(async () => statut(409));
    fetchMock.mockImplementationOnce(async () => statut(500));
    await passage();
    const sorties = JSON.stringify([h.alerte.mock.calls, journaux.map((j) => j.mock.calls)]);
    for (const interdit of [SECRET, id(1), id(2), id(3), appId(1), "site:"])
      expect(sorties).not.toContain(interdit);
  });
});
