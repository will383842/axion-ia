// Le balayage qui envoie au CRM les indicateurs des apporteurs. Le calcul des ventes est doublé ici
// (il a ses propres tests). Aucune donnée réelle.
import { createHash } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  type Ligne = Record<string, unknown>;
  const etat = {
    apporteurs: [] as Ligne[],
    suivis: [] as Ligne[],
    changements: [] as Ligne[],
    oppositions: [] as Ligne[],
    ventes: new Map<string, unknown>(),
    lectures: 0,
    erreur: null as unknown,
    calculs: [] as string[][],
  };

  function vrai(valeur: unknown, filtre: unknown): boolean {
    if (filtre === null || typeof filtre !== "object") return valeur === filtre;
    const f = filtre as Record<string, unknown>;
    if ("not" in f) return valeur !== f["not"];
    if ("in" in f) return (f["in"] as unknown[]).includes(valeur);
    if ("gt" in f) return (valeur as string) > (f["gt"] as string);
    return false;
  }
  const correspond = (l: Ligne, where: Ligne) =>
    Object.entries(where).every(([cle, filtre]) => vrai(l[cle] ?? null, filtre));
  function lire(table: Ligne[], a: Ligne, cle: string): Ligne[] {
    etat.lectures += 1;
    if (etat.erreur) throw etat.erreur;
    const select = a["select"] as Record<string, true>;
    return table
      .filter((l) => correspond(l, (a["where"] ?? {}) as Ligne))
      .sort((x, y) => String(x[cle]).localeCompare(String(y[cle])))
      .slice(0, (a["take"] as number | undefined) ?? Infinity)
      .map((l) => Object.fromEntries(Object.keys(select).map((k) => [k, l[k] ?? null])));
  }

  // Aucune autre méthode : un `create`, `upsert`, `update` ou `delete` lèverait.
  const prisma = {
    apporteurReseau: { findMany: vi.fn(async (a: Ligne) => lire(etat.apporteurs, a, "id")) },
    apporteurChangementEmail: {
      findMany: vi.fn(async (a: Ligne) => lire(etat.changements, a, "apporteurId")),
    },
    empreinteInterdite: { findMany: vi.fn(async () => []) },
    emailOpposition: {
      findMany: vi.fn(async (a: Ligne) => lire(etat.oppositions, a, "emailHash")),
    },
    crmReseauSynchro: {
      findMany: vi.fn(async (a: Ligne) => lire(etat.suivis, a, "apporteurId")),
      updateMany: vi.fn(async (a: { where: Ligne; data: Ligne }) => {
        const l = etat.suivis.filter((s) => correspond(s, a.where));
        for (const s of l) Object.assign(s, a.data);
        return { count: l.length };
      }),
    },
  };
  const calculer = vi.fn(async (ids: readonly string[]) => {
    etat.calculs.push([...ids]);
    return new Map(ids.map((id) => [id, structuredClone(etat.ventes.get(id))]));
  });
  return { etat, prisma, calculer, alerte: vi.fn(async (_: unknown) => undefined) };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("../alerts", () => ({ alertCrmSync: h.alerte }));
vi.mock("../ventes-reseau", () => ({ calculerVentesReseau: h.calculer }));

import { configReseauIndicateurs } from "../config";
import {
  BUDGET_INDICATEURS_MS,
  DELAI_INDICATEURS_MS,
  PART_RESERVEE_AUX_ECHECS,
  PLAFOND_INDICATEURS,
  balayerIndicateursReseau,
  semaineIsoParis,
} from "../reseau-indicateurs";
import { CHEMIN_RESEAU_INDICATEURS, signatureReseau } from "../reseau-signature";

const SECRET = "x".repeat(40);
const BASE = "https://crm.exemple.invalid/api/internal/partners/v1/";
// Mercredi 23 décembre 2026 : semaine ISO 2026-W52.
const T0 = new Date("2026-12-23T12:00:00.000Z");
const MINUTE = 60_000;
const JOUR = 86_400_000;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const VENTES = () => ({
  departement: "38",
  cooptations: 2,
  ventes: [
    { jour: "2026-07-15", nombre: 2, ca_centimes: 1000 },
    { jour: "2026-08-01", nombre: 1, ca_centimes: 400 },
  ],
});

function apporteur(n: number, x: Record<string, unknown> = {}) {
  h.etat.apporteurs.push({
    id: id(n),
    statut: "signe",
    signeParSocieteAt: new Date("2026-03-02T10:00:00Z"),
    contratSigneCle: "cle",
    emailHash: `empreinte-${n}`,
    ...x,
  });
  h.etat.suivis.push({
    apporteurId: id(n),
    acquitteLe: T0,
    emisLe: T0,
    refuseLe: null,
    empreinte: "photo",
    empreinteRefusee: null,
    version: 3,
    dernierCode: "200_cree",
    dernierEssaiLe: T0,
    empreinteIndicateurs: null,
  });
  h.etat.ventes.set(id(n), VENTES());
}

const json = (status: number, corps: unknown) => new Response(JSON.stringify(corps), { status });
const ok = (resultat: string) => json(200, { ok: true, resultat });

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const corps = (i: number) =>
  JSON.parse(fetchMock.mock.calls[i]![1].body as string) as Record<string, unknown>;
const entetes = (i: number) => fetchMock.mock.calls[i]![1].headers as Record<string, string>;
const suivi = (n: number) => h.etat.suivis.find((s) => s["apporteurId"] === id(n))!;
const note = (n = 1) => suivi(n)["empreinteIndicateurs"] as string | null;
const refDe = (n: number) => `site:apporteur:${id(n)}`;
const references = (depuis = 0) =>
  fetchMock.mock.calls.slice(depuis).map((_c, i) => corps(depuis + i)["reference_externe"]);
const ACQUITTEE = /^2026-W52:[0-9a-f]{40}$/;
const ESSAI = /^essai:[0-9a-f]{40}$/;
const natures = () => h.alerte.mock.calls.map(([a]) => (a as { nature?: string }).nature);

function passage(decalage = 0) {
  const maintenant = new Date(T0.getTime() + decalage);
  vi.setSystemTime(maintenant);
  return balayerIndicateursReseau(maintenant);
}

let journaux: ReturnType<typeof vi.spyOn>[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  h.etat.apporteurs = [];
  h.etat.suivis = [];
  h.etat.changements = [];
  h.etat.oppositions = [];
  h.etat.ventes = new Map();
  h.etat.lectures = 0;
  h.etat.erreur = null;
  h.etat.calculs = [];
  h.alerte.mockClear();
  h.calculer.mockClear();
  h.prisma.crmReseauSynchro.updateMany.mockClear();
  apporteur(1);
  fetchMock.mockReset().mockImplementation(async () => ok("cree"));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_INDICATEURS_ENABLED", "true");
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
    ["CRM_SYNC_RESEAU_INDICATEURS_ENABLED", "false"],
    ["CRM_SYNC_RESEAU_INDICATEURS_ENABLED", ""],
    ["CRM_SYNC_RESEAU_ENABLED", "false"],
    ["CRM_SYNC_ENABLED", "false"],
  ])("%s=%s : zéro lecture, zéro calcul, zéro envoi", async (cle, valeur) => {
    vi.stubEnv(cle, valeur);
    await passage();
    expect(h.etat.lectures).toBe(0);
    expect(h.calculer).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("l'URL est celle de la photo, dernier segment remplacé", () => {
    expect(configReseauIndicateurs()?.url).toBe(`${BASE}reseau-apporteur-indicateurs`);
  });

  it("configuration absente : une alerte, zéro lecture", async () => {
    vi.stubEnv("CRM_RESEAU_SECRET", "");
    expect((await passage()).arret).toBe("configuration");
    expect(h.etat.lectures).toBe(0);
  });
});

describe("l'envoi", () => {
  it("corps aux clés fermées, signé, clé tirée du corps exact", async () => {
    expect(await passage()).toMatchObject({ envoyes: 1, acquittes: 1, arret: null });
    expect(fetchMock.mock.calls[0]![0]).toBe(`${BASE}reseau-apporteur-indicateurs`);
    expect(corps(0)).toEqual({
      reference_externe: `site:apporteur:${id(1)}`,
      ...VENTES(),
      emis_le: T0.toISOString(),
    });
    const brut = fetchMock.mock.calls[0]![1].body as string;
    const cle = `site-ri:${id(1)}:${createHash("sha256").update(brut).digest("hex").slice(0, 32)}`;
    expect(entetes(0)["Idempotency-Key"]).toBe(cle);
    expect(entetes(0)["X-Partners-Signature"]).toBe(
      signatureReseau(
        SECRET,
        entetes(0)["X-Partners-Timestamp"]!,
        cle,
        brut,
        CHEMIN_RESEAU_INDICATEURS,
      ),
    );
    expect(note()).toMatch(ACQUITTEE);
  });

  it("`emis_le` date le passage ; la signature, l'envoi réel", async () => {
    vi.setSystemTime(T0.getTime() + 5000);
    await balayerIndicateursReseau(T0);
    expect(corps(0)["emis_le"]).toBe(T0.toISOString());
    expect(entetes(0)["X-Partners-Timestamp"]).toBe(String(T0.getTime() / 1000 + 5));
  });

  it("réservation posée AVANT l'envoi", async () => {
    let pendant: string | null = null;
    fetchMock.mockImplementationOnce(async () => {
      pendant = note();
      return ok("cree");
    });
    await passage();
    expect(pendant).toMatch(ESSAI);
    expect(note()).toBe(`2026-W52:${String(pendant).slice("essai:".length)}`);
  });

  it("réservation manquée (count = 0) : aucun envoi, on passe au suivant", async () => {
    apporteur(2);
    h.prisma.crmReseauSynchro.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await passage()).toMatchObject({ envoyes: 1, acquittes: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("A acquitté, B en délai, retour à A : A est renvoyé", async () => {
    await passage();
    h.etat.ventes.set(id(1), { ...VENTES(), cooptations: 3 });
    fetchMock.mockRejectedValueOnce(Object.assign(new Error("x"), { name: "TimeoutError" }));
    expect((await passage(15 * MINUTE)).arret).toBe("delai");
    h.etat.ventes.set(id(1), VENTES());
    await passage(30 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(corps(2)["cooptations"]).toBe(2);
    expect(note()).toMatch(ACQUITTEE);
  });

  it("anomalie et sain dans le même passage : seul le sain part", async () => {
    apporteur(2);
    h.etat.ventes.set(id(1), { anomalie: "lecture_incomplete" });
    expect(await passage()).toMatchObject({ anomalies: 1, envoyes: 1, acquittes: 1 });
    expect(references()).toEqual([refDe(2)]);
    expect(note(1)).toBeNull();
  });

  it("les colonnes de la photo restent intactes", async () => {
    const avant = { ...suivi(1) };
    await passage();
    const { empreinteIndicateurs: _a, ...reste } = avant;
    const { empreinteIndicateurs: apres, ...maintenant } = suivi(1);
    expect(apres).not.toBeNull();
    expect(maintenant).toEqual(reste);
    expect(h.etat.suivis).toHaveLength(1);
  });

  it("une valeur changée entre-temps n'est pas écrasée", async () => {
    fetchMock.mockImplementationOnce(async () => {
      suivi(1)["empreinteIndicateurs"] = "autre-passage";
      return ok("cree");
    });
    await passage();
    expect(note()).toBe("autre-passage");
  });

  it.each(["2A", "2B", "01", "95", "971", "976"])("département %s admis", async (d) => {
    h.etat.ventes.set(id(1), { ...VENTES(), departement: d });
    await passage();
    expect(corps(0)["departement"]).toBe(d);
  });

  it.each(["00", "20", "96", "977", "38000", "Isère", ""])(
    "département « %s » : null",
    async (d) => {
      h.etat.ventes.set(id(1), { ...VENTES(), departement: d });
      await passage();
      expect(corps(0)["departement"]).toBeNull();
    },
  );

  it("aucune vente réelle : `[]` est envoyé", async () => {
    h.etat.ventes.set(id(1), { departement: null, cooptations: 0, ventes: [] });
    await passage();
    expect(corps(0)).toMatchObject({ departement: null, cooptations: 0, ventes: [] });
  });

  it("anomalie : zéro appel, zéro écriture, une alerte", async () => {
    h.etat.ventes.set(id(1), { anomalie: "lecture_incomplete" });
    expect(await passage()).toMatchObject({ anomalies: 1, envoyes: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(note()).toBeNull();
    expect(natures()).toEqual(["indicateurs_anomalie"]);
  });

  it("même empreinte : zéro appel ; vente annulée : série complète sans elle", async () => {
    await passage();
    await passage(15 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    h.etat.ventes.set(id(1), { ...VENTES(), ventes: VENTES().ventes.slice(1) });
    await passage(30 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(corps(1)["ventes"]).toEqual(VENTES().ventes.slice(1));
  });

  it("nouvelle semaine de Paris : renvoi", async () => {
    await passage();
    // Dimanche 27, 23 h 30 à Paris : encore la même semaine.
    await passage(Date.parse("2026-12-27T22:30:00Z") - T0.getTime());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // Lundi 28, 00 h 30 à Paris (dimanche en UTC).
    await passage(Date.parse("2026-12-27T23:30:00Z") - T0.getTime());
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("changement d'année : l'année ISO compte, pas l'année civile", async () => {
    expect(semaineIsoParis(new Date("2026-12-31T12:00:00Z"))).toBe("2026-W53");
    expect(semaineIsoParis(new Date("2027-01-01T12:00:00Z"))).toBe("2026-W53");
    expect(semaineIsoParis(new Date("2027-01-04T12:00:00Z"))).toBe("2027-W01");
    // Même numéro de semaine, un an plus tard : renvoi.
    await passage(Date.parse("2026-01-01T12:00:00Z") - T0.getTime());
    await passage(Date.parse("2027-01-07T12:00:00Z") - T0.getTime());
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("qui est envoyé", () => {
  it.each([
    ["non contresigné", { signeParSocieteAt: null }],
    ["sans contrat signé", { contratSigneCle: null }],
    ["refusé", { statut: "refuse" }],
  ])("apporteur %s : rien", async (_nom, x) => {
    h.etat.apporteurs = [];
    h.etat.suivis = [];
    apporteur(1, x);
    await passage();
    expect(h.calculer).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("résilié : envoyé", async () => {
    h.etat.apporteurs[0]!["statut"] = "resilie";
    expect((await passage()).acquittes).toBe(1);
  });

  it("photo non acquittée, ou jamais tentée : rien", async () => {
    suivi(1)["acquitteLe"] = null;
    await passage();
    h.etat.suivis = [];
    await passage();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.calculer).not.toHaveBeenCalled();
  });

  it("fiche accusée AVANT la contresignature : le CRM la croit « en attente », rien", async () => {
    suivi(1)["emisLe"] = new Date("2026-03-01T10:00:00Z");
    await passage();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("écarté (demande d'effacement) : rien", async () => {
    h.etat.oppositions = [{ emailHash: "empreinte-1", effacementDemandeLe: T0 }];
    await passage();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("mise à l'écart illisible : arrêt, zéro envoi", async () => {
    h.prisma.emailOpposition.findMany.mockRejectedValueOnce(new Error("x"));
    expect((await passage()).arret).toBe("oppositions_illisibles");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("devenu inéligible pendant le passage : relu juste avant l'envoi", async () => {
    apporteur(2);
    fetchMock.mockImplementationOnce(async () => {
      for (const s of h.etat.suivis) s["acquitteLe"] = null;
      return ok("cree");
    });
    expect((await passage()).envoyes).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("réponses du CRM", () => {
  it("ignore : la marque d'essai reste, alerte, un seul essai dans le passage", async () => {
    fetchMock.mockImplementation(async () => ok("ignore"));
    expect(await passage()).toMatchObject({ ignores: 1, envoyes: 1, acquittes: 0 });
    expect(note()).toMatch(ESSAI);
    expect(natures()).toEqual(["indicateurs_ignore"]);
  });

  it("200 inconnu : alerte, la marque d'essai reste", async () => {
    fetchMock.mockImplementation(async () => ok("autre chose"));
    expect((await passage()).inconnus).toBe(1);
    expect(note()).toMatch(ESSAI);
    expect(natures()).toEqual(["indicateurs_inconnu"]);
  });

  it.each([
    [422, "indicateurs_refus"],
    [409, "indicateurs_conflit"],
  ])("%s : pas d'essai 15 min après, essai le lendemain", async (status, nature) => {
    fetchMock.mockImplementationOnce(async () => json(status, { erreur: "x" }));
    await passage();
    expect(note()).toMatch(/^refus:2026-12-23:[0-9a-f]{40}$/);
    expect(note()!.length).toBeLessThanOrEqual(64);
    expect(natures()).toEqual([nature]);
    await passage(15 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await passage(JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(note()).toMatch(ACQUITTEE);
  });

  it("422 : un contenu qui change repart le même jour", async () => {
    fetchMock.mockImplementationOnce(async () => json(422, { erreur: "x" }));
    await passage();
    h.etat.ventes.set(id(1), { ...VENTES(), cooptations: 3 });
    await passage(15 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("422 : les autres partent quand même", async () => {
    apporteur(2);
    fetchMock.mockImplementationOnce(async () => json(422, { erreur: "x" }));
    expect(await passage()).toMatchObject({ refus: 1, acquittes: 1, envoyes: 2 });
  });

  it.each([401, 403, 404, 413, 429, 500, 503])(
    "%s : arrêt du passage, seule la réservation est écrite",
    async (status) => {
      apporteur(2);
      fetchMock.mockImplementation(async () => json(status, { erreur: "x" }));
      expect(await passage()).toMatchObject({ envoyes: 1, arret: String(status) });
      expect(h.prisma.crmReseauSynchro.updateMany).toHaveBeenCalledTimes(1);
      const notes = [note(1), note(2)];
      expect(notes.filter((n) => n === null)).toHaveLength(1);
      expect(notes.find((n) => n !== null)).toMatch(ESSAI);
      expect(natures()).toEqual(["indicateurs_canal"]);
    },
  );

  it("réseau coupé, puis 200 non conforme : arrêt, la marque d'essai reste", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect((await passage()).arret).toBe("reseau");
    fetchMock.mockImplementationOnce(async () => new Response("<html>", { status: 200 }));
    expect((await passage(MINUTE)).arret).toBe("200_non_conforme");
    expect(note()).toMatch(ESSAI);
  });

  it("5xx puis essai suivant : autre `emis_le` ET autre clé", async () => {
    fetchMock.mockImplementationOnce(async () => json(503, { erreur: "x" }));
    await passage();
    await passage(15 * MINUTE);
    expect(corps(1)["emis_le"]).not.toBe(corps(0)["emis_le"]);
    expect(entetes(1)["Idempotency-Key"]).not.toBe(entetes(0)["Idempotency-Key"]);
    expect({ ...corps(1), emis_le: null }).toEqual({ ...corps(0), emis_le: null });
  });
});

describe("plafond, budget, base, journaux", () => {
  const remplir = (n: number) => {
    for (let i = 2; i <= n; i += 1) apporteur(i);
  };

  it("plafond par passage, puis le reste au suivant", async () => {
    remplir(PLAFOND_INDICATEURS + 5);
    expect((await passage()).envoyes).toBe(PLAFOND_INDICATEURS);
    expect((await passage(15 * MINUTE)).envoyes).toBe(5);
  });

  it("les jamais envoyées passent avant les refusées d'un autre jour", async () => {
    remplir(PLAFOND_INDICATEURS + 1);
    for (const s of h.etat.suivis.slice(0, PLAFOND_INDICATEURS))
      s["empreinteIndicateurs"] = `refus:2026-12-22:${"0".repeat(40)}`;
    await passage();
    expect(corps(0)["reference_externe"]).toBe(`site:apporteur:${id(PLAFOND_INDICATEURS + 1)}`);
  });

  it("des lignes toujours ignorées ne gardent pas toute la place", async () => {
    remplir(PLAFOND_INDICATEURS * 2);
    fetchMock.mockImplementation(async () => ok("ignore"));
    for (let i = 0; i < 8; i += 1) await passage(i * 15 * MINUTE);
    const vus = new Set(fetchMock.mock.calls.map((_c, i) => corps(i)["reference_externe"]));
    expect(vus.size).toBe(PLAFOND_INDICATEURS * 2);
  });

  it("20 lignes toujours ignorées : la ligne modifiée part en premier", async () => {
    await passage();
    remplir(PLAFOND_INDICATEURS + 1);
    fetchMock.mockImplementation(async () => ok("ignore"));
    await passage(15 * MINUTE);
    h.etat.ventes.set(id(1), { ...VENTES(), cooptations: 3 });
    const avant = fetchMock.mock.calls.length;
    await passage(30 * MINUTE);
    expect(references(avant)[0]).toBe(refDe(1));
  });

  it("une ligne toujours en 500 ne bloque pas les modifiées au passage suivant", async () => {
    fetchMock.mockImplementation(async (_url, init) =>
      String(init.body).includes(id(1)) ? json(500, { erreur: "x" }) : ok("cree"),
    );
    await passage();
    remplir(9);
    expect(await passage(15 * MINUTE)).toMatchObject({ acquittes: 8, arret: "500" });
    expect(references().at(-1)).toBe(refDe(1));
  });

  it("les lignes en échec gardent leur part du plafond", async () => {
    remplir(PLAFOND_INDICATEURS * 2);
    const echecs = new Set<unknown>();
    for (let n = 1; n <= PART_RESERVEE_AUX_ECHECS + 2; n += 1) {
      suivi(n)["empreinteIndicateurs"] = `essai:${"0".repeat(40)}`;
      echecs.add(refDe(n));
    }
    await passage();
    const enEchec = references().map((r) => echecs.has(r));
    const tete = PLAFOND_INDICATEURS - PART_RESERVEE_AUX_ECHECS;
    expect(enEchec).toEqual([
      ...Array<boolean>(tete).fill(false),
      ...Array<boolean>(PART_RESERVEE_AUX_ECHECS).fill(true),
    ]);
  });

  it("une modification passe avant les renvois hebdomadaires", async () => {
    remplir(PLAFOND_INDICATEURS + 5);
    await passage();
    await passage(15 * MINUTE);
    h.etat.ventes.set(id(7), { ...VENTES(), cooptations: 3 });
    const avant = fetchMock.mock.calls.length;
    await passage(7 * JOUR);
    expect(references(avant)[0]).toBe(refDe(7));
  });

  it("budget de temps : aucun envoi ne commence s'il peut le dépasser", async () => {
    remplir(3);
    fetchMock.mockImplementation(async () => {
      vi.setSystemTime(Date.now() + BUDGET_INDICATEURS_MS - DELAI_INDICATEURS_MS + 1);
      return ok("cree");
    });
    expect((await passage()).envoyes).toBe(1);
  });

  it("une préparation lente ne mange pas le budget des envois", async () => {
    h.calculer.mockImplementationOnce(async (ids: readonly string[]) => {
      vi.setSystemTime(Date.now() + BUDGET_INDICATEURS_MS);
      return new Map(ids.map((x) => [x, structuredClone(h.etat.ventes.get(x))]));
    });
    await passage();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("plus de 500 apporteurs : la pagination les voit tous", async () => {
    remplir(501);
    await passage();
    expect(h.etat.calculs.flat()).toHaveLength(501);
  });

  it.each(["P2021", "P2022"])("%s : arrêt propre, zéro envoi, sans alerte", async (code) => {
    h.etat.erreur = Object.assign(new Error("x"), { code });
    expect((await passage()).arret).toBe("table_absente");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("journaux et alertes : aucune valeur, aucun identifiant, aucun secret", async () => {
    remplir(2);
    fetchMock.mockImplementationOnce(async () => json(422, { erreur: "SENTINELLE_CRM" }));
    fetchMock.mockImplementationOnce(async () => json(500, { erreur: "SENTINELLE_CRM" }));
    await passage();
    const tout = JSON.stringify([journaux.map((j) => j.mock.calls), h.alerte.mock.calls]);
    for (const interdit of [SECRET, id(1), id(2), "1000", "2026-07-15", "SENTINELLE"])
      expect(tout).not.toContain(interdit);
  });
});

describe("dossiers d'essai", () => {
  const ESSAI = { noteInterne: "ESSAI recette 28/12 : dossier d'essai" };

  it("photo déjà acquittée puis marqué essai : aucun indicateur ne part", async () => {
    Object.assign(h.etat.apporteurs[0]!, ESSAI);
    apporteur(2);
    await passage();
    expect(references()).toEqual([refDe(2)]);
    expect(note(1)).toBeNull();
  });

  it("marqué essai entre la préparation et l'envoi : rien ne part", async () => {
    apporteur(2);
    fetchMock.mockImplementationOnce(async () => {
      for (const a of h.etat.apporteurs) Object.assign(a, ESSAI);
      return ok("cree");
    });
    await passage();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
