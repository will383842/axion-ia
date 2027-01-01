// V2-24 : le balayage qui envoie au CRM la photo des apporteurs contresignés. Aucune donnée réelle.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  type Ligne = Record<string, unknown>;
  const etat = {
    apporteurs: [] as Ligne[],
    resiliations: [] as Ligne[],
    suivis: [] as Ligne[],
    changements: [] as Ligne[],
    oppositions: [] as Ligne[],
    interdites: [] as Ligne[],
    lectures: 0,
    erreur: null as unknown,
    /** Panne d'une seule des trois lectures de la mise à l'écart. */
    panne: null as null | { table: string; erreur: unknown },
    /** Lectures de la colonne `emailHash` des apporteurs (mise à l'écart). */
    empreintesLues: 0,
  };

  function vrai(valeur: unknown, filtre: unknown): boolean {
    if (filtre === null || typeof filtre !== "object" || filtre instanceof Date)
      return valeur === filtre;
    const f = filtre as Record<string, unknown>;
    if ("not" in f) return (valeur ?? null) !== f["not"];
    if ("in" in f) return (f["in"] as unknown[]).includes(valeur);
    if ("gt" in f) return (valeur as string) > (f["gt"] as string);
    if ("lt" in f) return valeur != null && (valeur as Date) < (f["lt"] as Date);
    return false;
  }
  function correspond(l: Ligne, where: Record<string, unknown>): boolean {
    return Object.entries(where).every(([cle, filtre]) =>
      cle === "OR"
        ? (filtre as Record<string, unknown>[]).some((w) => correspond(l, w))
        : vrai(l[cle] ?? null, filtre),
    );
  }
  // La doublure respecte `select` et `take` : une colonne non demandée ne sort pas.
  function lire(table: Ligne[], args: Record<string, unknown>, cle: string): Ligne[] {
    etat.lectures += 1;
    if (etat.erreur) throw etat.erreur;
    const select = args["select"] as Record<string, true>;
    return table
      .filter((l) => correspond(l, (args["where"] ?? {}) as Record<string, unknown>))
      .sort((a, b) => String(a[cle]).localeCompare(String(b[cle])))
      .slice(0, (args["take"] as number | undefined) ?? Infinity)
      .map((l) => Object.fromEntries(Object.keys(select).map((k) => [k, l[k] ?? null])));
  }

  function lireEcart(table: string, lignes: Ligne[], a: Record<string, unknown>, cle: string) {
    const rendu = lire(lignes, a, cle);
    if (etat.panne?.table === table) throw etat.panne.erreur;
    return rendu;
  }

  const prisma = {
    apporteurReseau: {
      findMany: vi.fn(async (a: Record<string, unknown>) => {
        // La lecture du caractère d'essai est la seule à demander la note interne.
        if ((a["select"] as Record<string, true>)["noteInterne"])
          return lireEcart("dossiers", etat.apporteurs, a, "id");
        if (!(a["select"] as Record<string, true>)["emailHash"])
          return lire(etat.apporteurs, a, "id");
        etat.empreintesLues += 1;
        return lireEcart("apporteurReseau", etat.apporteurs, a, "id");
      }),
    },
    apporteurChangementEmail: {
      findMany: vi.fn(async (a: Record<string, unknown>) =>
        lireEcart("apporteurChangementEmail", etat.changements, a, "apporteurId"),
      ),
    },
    emailOpposition: {
      findMany: vi.fn(async (a: Record<string, unknown>) =>
        lireEcart("emailOpposition", etat.oppositions, a, "emailHash"),
      ),
    },
    empreinteInterdite: {
      findMany: vi.fn(async () => {
        if (etat.panne?.table === "empreinteInterdite") throw etat.panne.erreur;
        return etat.interdites;
      }),
    },
    apporteurResiliation: {
      findMany: vi.fn(async (a: Record<string, unknown>) =>
        lire(etat.resiliations, a, "apporteurId"),
      ),
    },
    crmReseauSynchro: {
      findMany: vi.fn(async (a: Record<string, unknown>) => lire(etat.suivis, a, "apporteurId")),
      upsert: vi.fn(async (a: { where: Ligne; create: Ligne; update: Ligne }) => {
        const l = etat.suivis.find((s) => s["apporteurId"] === a.where["apporteurId"]);
        if (l) Object.assign(l, a.update);
        else etat.suivis.push({ version: 0, ...a.create });
      }),
      update: vi.fn(async (a: { where: Ligne; data: Ligne }) => {
        const l = etat.suivis.find((s) => s["apporteurId"] === a.where["apporteurId"]);
        Object.assign(l!, a.data);
      }),
      updateMany: vi.fn(async (a: { where: Record<string, unknown>; data: Ligne }) => {
        const l = etat.suivis.filter((s) => correspond(s, a.where));
        for (const s of l) {
          const { version, ...reste } = a.data;
          Object.assign(s, reste);
          if (version) s["version"] = (s["version"] as number) + 1;
        }
        return { count: l.length };
      }),
    },
  };
  return { etat, prisma, alerte: vi.fn(async (_: unknown) => undefined) };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("../alerts", () => ({ alertCrmSync: h.alerte }));

import { CHEMIN_URL_RESEAU, configReseau, isCrmSyncReseauEnabled } from "../config";
import { CLES_RESEAU } from "../instantane-apporteur";
import { PLAFOND_ENVOIS, balayerReseauApporteurs } from "../reseau-apporteur";
import { CHEMIN_RESEAU_SYNCHRO, signatureReseau } from "../reseau-signature";

const SECRET = "secret-de-test-".padEnd(40, "x");
const URL_TEST = `https://crm.exemple.invalid${CHEMIN_RESEAU_SYNCHRO}`;
const T0 = new Date("2026-12-23T12:00:00.000Z");
const HEURE = 3_600_000;
const JOUR = 24 * HEURE;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const empreinte = (n: number) => `SENTINELLE_EMPREINTE_${n}`;
/** Ce que pose la voie d'effacement : une opposition portant la marque. */
const marque = (emailHash: string) => ({ emailHash, effacementDemandeLe: T0 });

function apporteur(n: number, x: Record<string, unknown> = {}) {
  return {
    id: id(n),
    statut: "signe",
    signeParSocieteAt: new Date("2026-03-02T10:00:00Z"),
    contratSigneCle: "SENTINELLE_CLE",
    resilieAt: null,
    statutJuridique: "sas",
    prenom: "SENTINELLE_PRENOM",
    nom: "SENTINELLE_NOM",
    email: "sentinelle@exemple.invalid",
    iban: "SENTINELLE_IBAN",
    siren: "SENTINELLE_SIREN",
    emailHash: empreinte(n),
    ...x,
  };
}

const json = (status: number, corps: unknown) => new Response(JSON.stringify(corps), { status });
const cree = () => json(200, { ok: true, resultat: "cree" });

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const corpsEnvoyes = () =>
  fetchMock.mock.calls.map(([, i]) => JSON.parse(i.body as string) as Record<string, string>);
const suivi = (n: number) => h.etat.suivis.find((s) => s["apporteurId"] === id(n))!;
const alertes = () => h.alerte.mock.calls.map(([a]) => a as { kind: string; detail?: string });

/**
 * Depuis la garde « sans empreinte » (ADR 0051 § m), la photo à six clés ne vaut plus que pour une
 * fiche ACCUSÉE par le CRM : au premier passage, chaque apporteur semé est tenu pour tel. Un essai
 * sur un « jamais tenté » appelle `jamaisTentes()`.
 */
let semerTentatives = true;
/** L'accusé posé au montage, antérieur à tout passage. */
const ACCUSE = new Date(0);
const jamaisTentes = () => {
  semerTentatives = false;
};

/** Un passage à l'instant `decalage` après T0, horloge comprise. */
function passage(decalage = 0) {
  if (semerTentatives) {
    semerTentatives = false;
    for (const a of h.etat.apporteurs)
      if (!h.etat.suivis.some((s) => s["apporteurId"] === a["id"]))
        h.etat.suivis.push({
          apporteurId: a["id"],
          version: 0,
          dernierEssaiLe: new Date(0),
          acquitteLe: ACCUSE,
        });
  }
  const maintenant = new Date(T0.getTime() + decalage);
  vi.setSystemTime(maintenant);
  return balayerReseauApporteurs(maintenant);
}

let journaux: ReturnType<typeof vi.spyOn>[];

beforeEach(() => {
  semerTentatives = true;
  vi.useFakeTimers({ toFake: ["Date"] });
  h.etat.apporteurs = [apporteur(1)];
  h.etat.resiliations = [];
  h.etat.suivis = [];
  h.etat.changements = [];
  h.etat.oppositions = [];
  h.etat.interdites = [];
  h.etat.lectures = 0;
  h.etat.erreur = null;
  h.etat.panne = null;
  h.etat.empreintesLues = 0;
  h.prisma.emailOpposition.findMany.mockClear();
  h.alerte.mockClear();
  fetchMock.mockReset().mockImplementation(async () => cree());
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
  vi.stubEnv("CRM_RESEAU_URL", URL_TEST);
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
    ["CRM_SYNC_RESEAU_ENABLED", "false"],
    ["CRM_SYNC_RESEAU_ENABLED", ""],
    ["CRM_SYNC_ENABLED", "false"],
  ])("%s=%s : aucune lecture, aucun fetch", async (cle, valeur) => {
    vi.stubEnv(cle, valeur);
    expect(isCrmSyncReseauEnabled()).toBe(false);
    await passage();
    expect(h.etat.lectures).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("secret identique à celui du canal existant : refusé, sans le journaliser", async () => {
    vi.stubEnv("SITE_SYNC_HMAC_SECRET", ` ${SECRET} `);
    expect(configReseau()).toBeNull();
    expect((await passage()).arret).toBe("configuration");
    expect(fetchMock).not.toHaveBeenCalled();
    const dit = JSON.stringify([h.alerte.mock.calls, journaux.map((j) => j.mock.calls)]);
    expect(dit).not.toContain(SECRET);
    vi.stubEnv("SITE_SYNC_HMAC_SECRET", `${SECRET}-autre`);
    expect(configReseau()).not.toBeNull();
  });

  it("le chemin exigé est le chemin signé", () => {
    expect(CHEMIN_URL_RESEAU).toBe(CHEMIN_RESEAU_SYNCHRO);
    expect(configReseau()).toStrictEqual({ url: URL_TEST, kid: "kid-1", secret: SECRET });
  });

  it.each([
    ["URL absente", "CRM_RESEAU_URL", ""],
    ["kid absent", "CRM_RESEAU_KID", ""],
    ["secret absent", "CRM_RESEAU_SECRET", ""],
    ["http", "CRM_RESEAU_URL", URL_TEST.replace("https", "http")],
    ["autre chemin", "CRM_RESEAU_URL", `${URL_TEST}/x`],
    ["barre finale", "CRM_RESEAU_URL", `${URL_TEST}/`],
    ["chemin normalisé", "CRM_RESEAU_URL", `https://crm.exemple.invalid/a/..${CHEMIN_URL_RESEAU}`],
    ["query", "CRM_RESEAU_URL", `${URL_TEST}?a=1`],
    ["query vide", "CRM_RESEAU_URL", `${URL_TEST}?`],
    ["fragment", "CRM_RESEAU_URL", `${URL_TEST}#`],
    ["identifiants", "CRM_RESEAU_URL", URL_TEST.replace("://", "://u:p@")],
    ["URL illisible", "CRM_RESEAU_URL", "pas une url"],
    ["kid majuscule", "CRM_RESEAU_KID", "Kid"],
    ["kid trop long", "CRM_RESEAU_KID", "a".repeat(33)],
    ["secret court", "CRM_RESEAU_SECRET", "a".repeat(31)],
  ])("%s : configuration nulle, une alerte, rien d'autre", async (_nom, cle, valeur) => {
    vi.stubEnv(cle, valeur);
    expect(configReseau()).toBeNull();
    const bilan = await passage();
    expect(bilan.arret).toBe("configuration");
    expect(h.etat.lectures).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(alertes()).toEqual([{ kind: "reseau_canal", detail: "configuration" }]);
  });
});

describe("envoi et acquittement", () => {
  it("six clés seulement, signature exacte, redirection refusée", async () => {
    await passage();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(URL_TEST);
    expect(init.redirect).toBe("error");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const corps = init.body as string;
    expect(Object.keys(JSON.parse(corps))).toEqual([...CLES_RESEAU]);
    expect(corps).not.toMatch(/sentinelle/i);
    const entetes = init.headers as Record<string, string>;
    expect(entetes["Content-Type"]).toBe("application/json");
    expect(entetes["X-Partners-Timestamp"]).toBe(String(T0.getTime() / 1000));
    expect(entetes["X-Partners-Signature"]).toBe(
      signatureReseau(SECRET, entetes["X-Partners-Timestamp"]!, entetes["Idempotency-Key"]!, corps),
    );
    expect(suivi(1)).toMatchObject({ version: 1, dernierCode: "200_cree" });
    expect(suivi(1)["acquitteLe"]).toEqual(T0);
    expect(suivi(1)["emisLe"]).toEqual(T0);
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("second passage sans changement : aucun envoi ; renvoi après 7 jours", async () => {
    await passage();
    await passage(7 * JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await passage(7 * JOUR + 1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(suivi(1)["version"]).toBe(2);
  });

  it("une photo qui change repart aussitôt", async () => {
    await passage();
    h.etat.apporteurs[0]!["statutJuridique"] = "micro_entrepreneur";
    await passage(HEURE);
    expect(corpsEnvoyes()[1]!["type"]).toBe("particulier");
  });

  it("réponse perdue : renvoi avec un emis_le neuf", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    const bilan = await passage();
    expect(bilan.arret).toBe("reseau");
    expect(suivi(1)["acquitteLe"]).toEqual(ACCUSE);
    await passage(HEURE);
    const [a, b] = corpsEnvoyes();
    expect(Date.parse(b!["emis_le"]!)).toBeGreaterThan(Date.parse(a!["emis_le"]!));
    expect(suivi(1)["acquitteLe"]).toEqual(new Date(T0.getTime() + HEURE));
  });

  it.each([
    ["au même instant", 0],
    ["après le début de ce passage", -HEURE],
  ])("ligne émise %s : différée au passage suivant", async (_nom, decalage) => {
    await passage();
    h.etat.apporteurs[0]!["statutJuridique"] = "micro_entrepreneur";
    await passage(decalage);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await passage(HEURE);
    expect(corpsEnvoyes()[1]!["emis_le"]).toBe(new Date(T0.getTime() + HEURE).toISOString());
  });

  it("un acquittement plus récent n'est pas écrasé", async () => {
    const plusTard = new Date(T0.getTime() + HEURE);
    fetchMock.mockImplementationOnce(async () => {
      Object.assign(suivi(1), { emisLe: plusTard, empreinte: "autre", version: 5 });
      return cree();
    });
    await passage();
    expect(suivi(1)).toMatchObject({ emisLe: plusTard, empreinte: "autre", version: 5 });
  });
});

describe("chaque réponse", () => {
  beforeEach(() => {
    h.etat.apporteurs = [apporteur(1), apporteur(2)];
  });

  it.each([404, 503, 401, 429, 400, 403, 500, 502, 201, 302])(
    "%s : panne de canal, arrêt au premier, état conservé, alerte",
    async (status) => {
      fetchMock.mockImplementation(async () => json(status, {}));
      const bilan = await passage();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(bilan.arret).toBe(String(status));
      expect(suivi(1)).toMatchObject({ version: 0, dernierCode: String(status) });
      expect(suivi(1)["acquitteLe"]).toEqual(ACCUSE);
      expect(suivi(1)["dernierEssaiLe"]).toEqual(T0);
      expect(alertes()).toEqual([{ kind: "reseau_canal", detail: String(status) }]);
    },
  );

  it.each([
    ["délai", new DOMException("x", "TimeoutError"), "delai"],
    ["redirection", new TypeError("unexpected redirect"), "reseau"],
  ])("%s : panne de canal", async (_nom, erreur, code) => {
    fetchMock.mockRejectedValue(erreur);
    expect((await passage()).arret).toBe(code);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["pas du JSON", "<html>"],
    ["ok faux", JSON.stringify({ ok: false, resultat: "cree" })],
    ["résultat inconnu", JSON.stringify({ ok: true, resultat: "autre" })],
    ["null", "null"],
    ["vide", ""],
    ["trop gros", JSON.stringify({ ok: true, resultat: "cree", x: "a".repeat(5000) })],
  ])("200 non conforme (%s) : panne de canal", async (_nom, texte) => {
    fetchMock.mockImplementation(async () => new Response(texte, { status: 200 }));
    expect((await passage()).arret).toBe("200_non_conforme");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("panne puis reprise", async () => {
    fetchMock.mockImplementationOnce(async () => json(503, {}));
    await passage();
    const bilan = await passage(HEURE);
    expect(bilan.acquittes).toBe(2);
    // Jamais essayé d'abord.
    expect(corpsEnvoyes()[1]!["reference_externe"]).toBe(`site:apporteur:${id(2)}`);
  });

  it("200 « ignore » : non acquitté, compté, alerté, retenté après 24 h seulement", async () => {
    fetchMock.mockImplementation(async () => json(200, { ok: true, resultat: "ignore" }));
    expect((await passage()).ignores).toBe(2);
    expect(suivi(1)["acquitteLe"]).toEqual(ACCUSE);
    expect(suivi(1)).toMatchObject({ dernierCode: "200_ignore", refuseLe: T0 });
    expect(suivi(1)["empreinteRefusee"]).toMatch(/^[0-9a-f]{64}$/);
    expect(alertes()).toEqual([
      { kind: "reseau_refus", nature: "ignore", count: 2, detail: "ignorés : 2" },
    ]);
    await passage(23 * HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await passage(25 * HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it.each([
    ["503", () => json(503, {}), "200_ignore"],
    ["409", () => json(409, {}), "200_ignore"],
    ["422", () => json(422, {}), "422"],
  ])("ignorée puis %s : le code gardé est le bon", async (_nom, reponse, code) => {
    h.etat.apporteurs = [apporteur(1)];
    fetchMock.mockImplementationOnce(async () => json(200, { ok: true, resultat: "ignore" }));
    await passage();
    fetchMock.mockImplementationOnce(async () => reponse());
    await passage(25 * HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(suivi(1)).toMatchObject({ dernierCode: code });
    expect(suivi(1)["refuseLe"]).toBeInstanceOf(Date);
  });

  it("une photo ignorée puis modifiée repart sans attendre", async () => {
    fetchMock.mockImplementationOnce(async () => json(200, { ok: true, resultat: "ignore" }));
    await passage();
    h.etat.apporteurs[0]!["statutJuridique"] = "micro_entrepreneur";
    await passage(HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("refus, conflit, ignore et anomalie : une alerte par nature", async () => {
    h.etat.apporteurs = [1, 2, 3].map((n) => apporteur(n));
    h.etat.apporteurs.push(apporteur(4, { statutJuridique: null }));
    fetchMock
      .mockImplementationOnce(async () => json(422, {}))
      .mockImplementationOnce(async () => json(409, {}))
      .mockImplementationOnce(async () => json(200, { ok: true, resultat: "ignore" }));
    await passage();
    expect(alertes().map((a) => (a as { nature?: string }).nature)).toEqual([
      "refus",
      "conflit",
      "anomalie",
      "ignore",
    ]);
  });

  it("422 : propre à l'apporteur, on continue ; retenté après 24 h seulement", async () => {
    fetchMock.mockImplementationOnce(async () => json(422, {}));
    const bilan = await passage();
    expect(bilan).toMatchObject({ refus: 1, acquittes: 1, arret: null });
    expect(suivi(1)["refuseLe"]).toEqual(T0);
    expect(suivi(1)["empreinteRefusee"]).toMatch(/^[0-9a-f]{64}$/);
    expect(alertes()[0]!.kind).toBe("reseau_refus");
    await passage(23 * HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await passage(25 * HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(suivi(1)).toMatchObject({ empreinteRefusee: null, refuseLe: null });
  });

  it("une photo refusée puis corrigée repart sans attendre", async () => {
    fetchMock.mockImplementationOnce(async () => json(422, {}));
    await passage();
    h.etat.apporteurs[0]!["statutJuridique"] = "micro_entrepreneur";
    await passage(HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("les trois premiers envois en 422 : arrêt et alerte", async () => {
    h.etat.apporteurs = [1, 2, 3, 4, 5].map((n) => apporteur(n));
    fetchMock.mockImplementation(async () => json(422, {}));
    const bilan = await passage();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(bilan.arret).toBe("422_en_serie");
    expect(alertes().map((a) => a.kind)).toEqual(["reseau_canal", "reseau_refus"]);
  });

  it("409 : alerte, et nouvel essai au passage suivant", async () => {
    fetchMock.mockImplementationOnce(async () => json(409, {}));
    expect(await passage()).toMatchObject({ acquittes: 1, arret: null });
    expect(alertes()[0]!.kind).toBe("reseau_refus");
    await passage(HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe("plafond, anomalies, pannes internes", () => {
  it("50 envois au plus par passage, le reste au suivant", async () => {
    h.etat.apporteurs = Array.from({ length: PLAFOND_ENVOIS + 3 }, (_, i) => apporteur(i + 1));
    expect((await passage()).envoyes).toBe(50);
    expect((await passage(HEURE)).envoyes).toBe(3);
  });

  it("au-delà d'une page de lecture, personne n'est pris pour un partant", async () => {
    h.etat.apporteurs = Array.from({ length: 501 }, (_, i) => apporteur(i + 1));
    for (let n = 0; n < 11; n += 1) await passage(n * HEURE);
    expect(h.etat.suivis.filter((s) => (s["acquitteLe"] as Date) > ACCUSE)).toHaveLength(501);
    expect(corpsEnvoyes().every((c) => c["statut"] === "actif")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(501);
  });

  it("seuls les contresignés signe ou resilie sont lus", async () => {
    jamaisTentes();
    h.etat.apporteurs = [
      apporteur(1, { signeParSocieteAt: null }),
      apporteur(2, { contratSigneCle: null }),
      apporteur(3, { statut: "a_verifier" }),
    ];
    await passage();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("une anomalie est comptée et alertée, jamais envoyée", async () => {
    h.etat.apporteurs = [apporteur(1, { statutJuridique: null })];
    expect((await passage()).anomalies).toBe(1);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(alertes()[0]!.kind).toBe("reseau_refus");
  });

  it("table absente (P2021) : sortie propre, dite au worker, sans alerte", async () => {
    h.etat.erreur = Object.assign(new Error("table absente"), { code: "P2021" });
    await expect(passage()).resolves.toMatchObject({ envoyes: 0, arret: "table_absente" });
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("autre panne de base : ne lève pas, ne journalise que le code", async () => {
    h.etat.erreur = Object.assign(new Error("SENTINELLE_DETAIL"), { code: "P1001" });
    await expect(passage()).resolves.toMatchObject({ arret: "P1001" });
    expect(JSON.stringify([h.alerte.mock.calls, journaux.map((j) => j.mock.calls)])).not.toMatch(
      /SENTINELLE/,
    );
  });

  it("aucun secret, corps ni identifiant dans les journaux et alertes", async () => {
    h.etat.apporteurs = [1, 2, 3].map((n) => apporteur(n));
    fetchMock
      .mockImplementationOnce(async () => json(422, { message: SECRET }))
      .mockImplementationOnce(async () => json(409, {}))
      .mockRejectedValueOnce(new Error(`${SECRET} ${id(3)}`));
    await passage();
    const dit = JSON.stringify([h.alerte.mock.calls, journaux.map((j) => j.mock.calls)]);
    expect(dit).not.toContain(SECRET);
    expect(dit).not.toContain("00000000-0000");
    expect(dit).not.toContain("reference_externe");
  });
});

describe("apporteur déjà transmis qui n'est plus candidat", () => {
  const efface = { statut: "refuse", contratSigneCle: null };

  it("un dernier envoi « termine » sans date, une alerte, puis plus rien", async () => {
    await passage();
    Object.assign(h.etat.apporteurs[0]!, efface);
    await passage(HEURE);
    expect(corpsEnvoyes()[1]).toMatchObject({ statut: "termine", contrat_fin_le: null });
    expect(Object.keys(corpsEnvoyes()[1]!)).toEqual([...CLES_RESEAU]);
    expect(alertes()).toMatchObject([{ kind: "reseau_refus" }]);
    await passage(30 * JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["à l'écriture de son acquittement", "updateMany"],
    ["à l'envoi suivant", "upsert"],
  ] as const)("retrait envoyé puis panne de base %s : l'alerte part", async (_nom, methode) => {
    h.etat.apporteurs = [apporteur(1), apporteur(2)];
    await passage();
    Object.assign(h.etat.apporteurs[0]!, efface);
    h.etat.apporteurs[1]!["statutJuridique"] = "micro_entrepreneur";
    // Le retrait (apporteur 1) passe en premier ; la panne tombe ensuite.
    const panne = Object.assign(new Error("panne"), { code: "P1001" });
    const doublure = h.prisma.crmReseauSynchro[methode];
    const reelle = doublure.getMockImplementation()!;
    if (methode === "upsert") doublure.mockImplementationOnce(reelle as never);
    doublure.mockRejectedValueOnce(panne);
    expect((await passage(HEURE)).arret).toBe("P1001");
    expect(corpsEnvoyes()[2]!["statut"]).toBe("termine");
    expect(alertes()).toContainEqual(
      expect.objectContaining({ kind: "reseau_refus", nature: "retrait", count: 1 }),
    );
  });

  it("retrait d'une ligne émise après le début de ce passage : différé au suivant", async () => {
    await passage();
    Object.assign(h.etat.apporteurs[0]!, efface);
    await passage(-HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await passage(HEURE);
    expect(corpsEnvoyes()[1]!["statut"]).toBe("termine");
  });

  it("résiliation datée : la fin suit resilieAt (veille en 11.1)", async () => {
    await passage();
    Object.assign(h.etat.apporteurs[0]!, efface, { resilieAt: new Date("2026-09-30T22:00:00Z") });
    h.etat.resiliations = [
      {
        apporteurId: id(1),
        fondement: "11.1",
        effetLe: new Date("2026-09-30T22:00:00Z"),
        executeeAt: T0,
      },
    ];
    await passage(HEURE);
    expect(corpsEnvoyes()[1]!["contrat_fin_le"]).toBe("2026-09-30");
  });

  it.each([
    ["sans contresignature", () => (h.etat.apporteurs[0]!["signeParSocieteAt"] = null)],
    ["ligne disparue", () => (h.etat.apporteurs = [])],
  ])("%s : rien n'est inventé, alerte seulement", async (_nom, casser) => {
    await passage();
    casser();
    await passage(HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(alertes()).toMatchObject([{ kind: "reseau_refus" }]);
  });

  it("jamais transmis : rien à retirer", async () => {
    jamaisTentes();
    Object.assign(h.etat.apporteurs[0]!, efface);
    await passage();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.alerte).not.toHaveBeenCalled();
  });
});

describe("demande d'effacement : l'apporteur est suspendu au CRM", () => {
  const dit = () => JSON.stringify([h.alerte.mock.calls, journaux.map((j) => j.mock.calls)]);

  it("contresigné, transmis puis marqué : « suspendu », six clés, alerte sans donnée", async () => {
    await passage();
    h.etat.oppositions = [marque(empreinte(1))];
    await passage(HEURE);
    const corps = corpsEnvoyes()[1]!;
    expect(corps).toMatchObject({ statut: "suspendu", contrat_fin_le: null });
    expect(Object.keys(corps)).toEqual([...CLES_RESEAU]);
    expect(fetchMock.mock.calls[1]![1].body as string).not.toMatch(/sentinelle/i);
    expect(alertes()).toEqual([
      {
        kind: "reseau_refus",
        nature: "ecarte",
        count: 1,
        detail: "suspendus après une demande d'effacement : 1",
      },
    ]);
    expect(dit()).not.toMatch(/sentinelle|00000000-0000/i);
    // Ensuite, rien avant le renvoi périodique, qui reste « suspendu ».
    await passage(2 * HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await passage(8 * JOUR);
    expect(corpsEnvoyes()[2]!["statut"]).toBe("suspendu");
  });

  it("opposition simple (sans demande d'effacement) : reste « actif »", async () => {
    await passage();
    h.etat.oppositions = [{ emailHash: empreinte(1), effacementDemandeLe: null }];
    await passage(HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await passage(8 * JOUR);
    expect(corpsEnvoyes()[1]!["statut"]).toBe("actif");
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("résilié et marqué : « termine »", async () => {
    await passage();
    Object.assign(h.etat.apporteurs[0]!, {
      statut: "resilie",
      resilieAt: new Date("2026-09-30T12:00:00Z"),
    });
    h.etat.oppositions = [marque(empreinte(1))];
    await passage(HEURE);
    expect(corpsEnvoyes()[1]).toMatchObject({ statut: "termine", contrat_fin_le: "2026-09-30" });
  });

  it("plus candidat et marqué : « termine »", async () => {
    await passage();
    Object.assign(h.etat.apporteurs[0]!, { statut: "refuse", contratSigneCle: null });
    h.etat.oppositions = [marque(empreinte(1))];
    await passage(HEURE);
    expect(corpsEnvoyes()[1]!["statut"]).toBe("termine");
  });

  const resilier = () =>
    Object.assign(h.etat.apporteurs[0]!, {
      statut: "resilie",
      resilieAt: new Date("2026-09-30T12:00:00Z"),
    });
  const dejaAccusee = () => [
    { apporteurId: id(1), version: 0, dernierEssaiLe: T0, acquitteLe: ACCUSE },
  ];

  it("marqué et jamais tenté : zéro appel", async () => {
    jamaisTentes();
    h.etat.oppositions = [marque(empreinte(1))];
    await passage();
    await passage(HEURE);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("marqué, fiche accusée : un envoi « suspendu »", async () => {
    h.etat.oppositions = [marque(empreinte(1))];
    h.etat.suivis = dejaAccusee();
    await passage(HEURE);
    expect(corpsEnvoyes().map((c) => c["statut"])).toEqual(["suspendu"]);
  });

  it("résilié, marqué et jamais tenté : zéro appel", async () => {
    jamaisTentes();
    resilier();
    h.etat.oppositions = [marque(empreinte(1))];
    await passage(HEURE);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("résilié, marqué et déjà accusé : « termine »", async () => {
    resilier();
    h.etat.oppositions = [marque(empreinte(1))];
    h.etat.suivis = dejaAccusee();
    await passage(HEURE);
    expect(corpsEnvoyes().map((c) => c["statut"])).toEqual(["termine"]);
  });

  it("préavis de résiliation, transmis puis marqué : « suspendu » avec la fin", async () => {
    h.etat.resiliations = [
      {
        apporteurId: id(1),
        fondement: "11.1",
        effetLe: new Date("2027-01-31T23:00:00Z"),
        executeeAt: null,
      },
    ];
    await passage();
    h.etat.oppositions = [marque(empreinte(1))];
    await passage(HEURE);
    expect(corpsEnvoyes()[1]).toMatchObject({ statut: "suspendu", contrat_fin_le: "2027-01-31" });
  });

  it("un « suspendu » passe avant un jamais essayé", async () => {
    await passage();
    h.etat.apporteurs.push(apporteur(2));
    // Connu du CRM (donc « déjà tenté »), sans date d'essai : il passe après un « suspendu ».
    h.etat.suivis.push({ apporteurId: id(2), version: 0, acquitteLe: new Date(0) });
    h.etat.oppositions = [marque(empreinte(1))];
    await passage(HEURE);
    expect(
      corpsEnvoyes()
        .slice(1)
        .map((c) => [c["reference_externe"], c["statut"]]),
    ).toEqual([
      [`site:apporteur:${id(1)}`, "suspendu"],
      [`site:apporteur:${id(2)}`, "actif"],
    ]);
  });

  it("aucun appel console ne contient une empreinte ou une adresse", async () => {
    await passage();
    h.etat.oppositions = [marque(empreinte(1))];
    fetchMock.mockRejectedValueOnce(new Error(`${empreinte(1)} sentinelle@exemple.invalid`));
    await passage(HEURE);
    h.etat.panne = {
      table: "emailOpposition",
      erreur: new Error(`${empreinte(1)} sentinelle@exemple.invalid`),
    };
    await passage(2 * HEURE);
    const appels = journaux.flatMap((j) => j.mock.calls);
    expect(appels.length).toBeGreaterThan(0);
    expect(appels.map((a) => a.map(String).join(" ")).join("\n")).not.toMatch(
      /sentinelle|exemple\.invalid/i,
    );
  });

  it("marque sur l'ancienne adresse d'un changement confirmé : « suspendu »", async () => {
    await passage();
    h.etat.changements = [{ apporteurId: id(1), statut: "confirmee", ancienEmailHash: "ANCIENNE" }];
    h.etat.oppositions = [marque("ANCIENNE")];
    await passage(HEURE);
    expect(corpsEnvoyes()[1]!["statut"]).toBe("suspendu");
  });

  it("trace d'effacement non levée, sans marque : « suspendu », jamais « actif »", async () => {
    await passage();
    h.etat.interdites = [{ empreinte: empreinte(1) }];
    await passage(HEURE);
    expect(corpsEnvoyes()[1]!["statut"]).toBe("suspendu");
  });

  it("changement seulement « a_confirmer » : l'ancienne empreinte n'est pas utilisée", async () => {
    await passage();
    h.etat.changements = [
      { apporteurId: id(1), statut: "a_confirmer", ancienEmailHash: "ANCIENNE" },
      { apporteurId: id(1), statut: "confirmee", ancienEmailHash: null },
    ];
    h.etat.oppositions = [marque("ANCIENNE")];
    await passage(HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("marque retirée : « actif » repart au passage suivant", async () => {
    await passage();
    h.etat.oppositions = [marque(empreinte(1))];
    await passage(HEURE);
    h.etat.oppositions = [];
    await passage(2 * HEURE);
    expect(corpsEnvoyes().map((c) => c["statut"])).toEqual(["actif", "suspendu", "actif"]);
  });

  it.each(
    [
      "apporteurReseau",
      "apporteurChangementEmail",
      "emailOpposition",
      "empreinteInterdite",
    ].flatMap((table) => ["P2021", "P2022", "P1001"].map((code) => [table, code] as const)),
  )("lecture de %s en échec (%s) : zéro appel, une alerte", async (table, code) => {
    await passage();
    fetchMock.mockClear();
    h.etat.apporteurs[0]!["statutJuridique"] = "micro_entrepreneur";
    h.etat.panne = { table, erreur: Object.assign(new Error("SENTINELLE_DETAIL"), { code }) };
    await expect(passage(HEURE)).resolves.toMatchObject({
      envoyes: 0,
      arret: "oppositions_illisibles",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    // `nature` propre : une autre alerte de canal du même jour ne la masque pas.
    expect(alertes()).toEqual([
      {
        kind: "reseau_canal",
        nature: "oppositions_illisibles",
        detail: "oppositions_illisibles",
      },
    ]);
    expect(dit()).not.toMatch(/SENTINELLE/);
  });

  it("drapeau éteint : aucune lecture des empreintes ni des oppositions, aucun envoi", async () => {
    vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "false");
    h.etat.oppositions = [marque(empreinte(1))];
    await passage();
    expect(h.etat.lectures).toBe(0);
    expect(h.etat.empreintesLues).toBe(0);
    expect(h.prisma.emailOpposition.findMany).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("dossiers d'essai : jamais envoyés au CRM", () => {
  const ESSAI = { noteInterne: "ESSAI recette 28/12 : dossier d'essai" };

  it.each([
    ["note posée par l'équipe", ESSAI],
    ["SIREN de la Société", { siren: "108018631" }],
    ["nom ESSAI et adresse +essai@", { nom: "ESSAI", email: "a+essai@exemple.invalid" }],
  ])("%s : aucun envoi, aucun suivi créé", async (_cas, x) => {
    jamaisTentes();
    // Le témoin (2) est déjà accusé : il part toujours.
    h.etat.suivis = [
      { apporteurId: id(2), version: 0, dernierEssaiLe: ACCUSE, acquitteLe: ACCUSE },
    ];
    h.etat.apporteurs = [apporteur(1, x), apporteur(2)];
    await passage();
    expect(corpsEnvoyes().map((c) => c["reference_externe"])).toEqual([`site:apporteur:${id(2)}`]);
    expect(h.etat.suivis.map((s) => s["apporteurId"])).toEqual([id(2)]);
  });

  it("marqué essai après un acquittement : le retrait part, une seule fois", async () => {
    await passage();
    Object.assign(h.etat.apporteurs[0]!, ESSAI);
    await passage(HEURE);
    await passage(2 * HEURE);
    await passage(9 * JOUR);
    expect(corpsEnvoyes().map((c) => c["statut"])).toEqual(["actif", "termine"]);
  });

  it("marqué essai entre la préparation et l'envoi : rien ne part", async () => {
    h.etat.apporteurs = [apporteur(1), apporteur(2)];
    fetchMock.mockImplementationOnce(async () => {
      Object.assign(h.etat.apporteurs[1]!, ESSAI);
      return cree();
    });
    const bilan = await passage();
    expect(bilan.envoyes).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // (2) n'a pas été essayé à ce passage : sa tentative d'avant est intacte.
    expect(suivi(2)["dernierEssaiLe"]).toEqual(new Date(0));
  });

  it("caractère d'essai illisible (lecture en échec) : rien ne part", async () => {
    h.etat.panne = {
      table: "dossiers",
      erreur: Object.assign(new Error("panne"), { code: "P1001" }),
    };
    const bilan = await passage();
    expect(bilan.arret).toBe("P1001");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("identité indéchiffrable : ni envoi ni retrait d'un dossier déjà acquitté", async () => {
    await passage();
    h.etat.apporteurs[0]!["nom"] = `enc:v2:${"0".repeat(24)}:00:${"0".repeat(32)}`;
    const bilan = await passage(8 * JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bilan.anomalies).toBe(1);
  });
});

describe("dossier illisible : le retrait de droit part, jamais « actif »", () => {
  const ILLISIBLE = `enc:v2:${"0".repeat(24)}:00:${"0".repeat(32)}`;
  const abimer = () => {
    h.etat.apporteurs[0]!["nom"] = ILLISIBLE;
  };
  const resilier = () => {
    Object.assign(h.etat.apporteurs[0]!, {
      statut: "resilie",
      resilieAt: new Date("2026-12-20T10:00:00Z"),
    });
  };
  const statuts = () => corpsEnvoyes().map((c) => c["statut"]);

  it("demande d'effacement après un envoi : « suspendu » part", async () => {
    await passage();
    abimer();
    h.etat.oppositions = [marque(empreinte(1))];
    const bilan = await passage(HEURE);
    expect(statuts()).toEqual(["actif", "suspendu"]);
    expect(bilan.anomalies).toBe(1);
  });

  it("résiliation après un essai sans réponse : « termine » part", async () => {
    fetchMock.mockRejectedValueOnce(new Error("coupure"));
    await passage();
    abimer();
    resilier();
    await passage(HEURE);
    expect(statuts()).toEqual(["actif", "termine"]);
  });

  it("devenu illisible entre la préparation et l'envoi : « suspendu » part, pas « actif »", async () => {
    h.etat.apporteurs = [apporteur(1), apporteur(2)];
    await passage();
    h.etat.oppositions = [marque(empreinte(2))];
    h.etat.apporteurs[0]!["statutJuridique"] = "micro_entrepreneur";
    fetchMock.mockClear().mockImplementationOnce(async () => {
      for (const a of h.etat.apporteurs) a["nom"] = ILLISIBLE;
      return cree();
    });
    // Le « suspendu » (2) passe avant ; (1), « actif » modifié, devient illisible entre-temps.
    await passage(HEURE);
    expect(statuts()).toEqual(["suspendu"]);

    h.etat.apporteurs = [apporteur(1), apporteur(2)];
    h.etat.suivis = [];
    h.etat.oppositions = [];
    semerTentatives = true;
    await passage(2 * HEURE);
    h.etat.oppositions = [marque(empreinte(1)), marque(empreinte(2))];
    fetchMock.mockClear().mockImplementationOnce(async () => {
      h.etat.apporteurs[1]!["nom"] = ILLISIBLE;
      return cree();
    });
    await passage(3 * HEURE);
    expect(statuts()).toEqual(["suspendu", "suspendu"]);
  });

  it("jamais tenté : rien ne part, même résilié", async () => {
    jamaisTentes();
    abimer();
    resilier();
    await passage();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("dossier d'essai après un envoi sans réponse", () => {
  const ESSAI = { noteInterne: "ESSAI recette 28/12 : dossier d'essai" };
  const statuts = () => corpsEnvoyes().map((c) => c["statut"]);

  it.each([
    ["réponse perdue", () => Promise.reject(new Error("coupure"))],
    ["réponse « ignoré »", async () => json(200, { ok: true, resultat: "ignore" })],
  ])("%s puis marqué essai : « termine », une seule fois", async (_cas, premiere) => {
    fetchMock.mockImplementationOnce(premiere);
    await passage();
    Object.assign(h.etat.apporteurs[0]!, ESSAI);
    await passage(25 * HEURE);
    await passage(26 * HEURE);
    await passage(10 * JOUR);
    expect(statuts()).toEqual(["actif", "termine"]);
  });

  const tentee = () => [{ apporteurId: id(1), version: 0, dernierEssaiLe: ACCUSE }];

  it("jamais accusé puis marqué essai : aucun envoi, une seule alerte", async () => {
    h.etat.suivis = tentee();
    jamaisTentes();
    Object.assign(h.etat.apporteurs[0]!, ESSAI);
    await passage();
    await passage(25 * HEURE);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(alertes()).toMatchObject([
      { kind: "reseau_refus", count: 1, detail: expect.stringContaining("à la main") },
    ]);
    expect(JSON.stringify(h.alerte.mock.calls)).not.toMatch(/sentinelle|00000000-0000/i);
  });

  it("vrai dossier tenté sans accusé puis sorti du réseau : rien", async () => {
    h.etat.suivis = tentee();
    jamaisTentes();
    h.etat.apporteurs[0]!["statut"] = "refuse";
    await passage();
    await passage(HEURE);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("jamais tenté : pas de photo sans empreinte d'adresse (ADR 0051 § m)", () => {
  it("synchro seule : aucun envoi, aucun suivi, compté sans alerte", async () => {
    jamaisTentes();
    for (const decalage of [0, HEURE]) {
      expect(await passage(decalage)).toMatchObject({ envoyes: 0, sans_empreinte: 1 });
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.etat.suivis).toEqual([]);
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("une anomalie reste signalée, même jamais tenté", async () => {
    jamaisTentes();
    h.etat.apporteurs = [apporteur(1, { statutJuridique: null })];
    expect(await passage()).toMatchObject({ anomalies: 1, sans_empreinte: 0, envoyes: 0 });
  });

  it("déjà accusée : la photo continue", async () => {
    expect(await passage()).toMatchObject({ envoyes: 1, sans_empreinte: 0 });
  });

  it("tenté sans accusé : rien, compté, sans alerte hors clôture", async () => {
    jamaisTentes();
    h.etat.suivis = [{ apporteurId: id(1), version: 0, dernierEssaiLe: ACCUSE }];
    expect(await passage()).toMatchObject({ envoyes: 0, sans_empreinte: 1 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.alerte).not.toHaveBeenCalled();
  });
});
