// L'envoi au CRM des compléments validés. Base et serveur CRM simulés. Données inventées.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  type Ligne = Record<string, unknown>;
  const etat = {
    complements: [] as Ligne[],
    presentations: [] as Ligne[],
    etablissements: [] as Ligne[],
    photos: [] as Ligne[],
    oppositions: [] as Ligne[],
    ecartes: new Set<string>(),
    essais: new Set<string>(),
    lectures: 0,
    erreur: null as unknown,
  };

  const egal = (a: unknown, b: unknown) =>
    a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;
  function vrai(valeur: unknown, filtre: unknown): boolean {
    if (filtre === null || typeof filtre !== "object" || filtre instanceof Date)
      return egal(valeur, filtre);
    const f = filtre as Record<string, unknown>;
    if ("not" in f) return !egal(valeur, f["not"]);
    if ("in" in f) return (f["in"] as unknown[]).includes(valeur);
    if ("startsWith" in f) return String(valeur ?? "").startsWith(f["startsWith"] as string);
    if ("gt" in f) return (valeur as string) > (f["gt"] as string);
    return correspond(valeur as Ligne, f);
  }
  function correspond(l: Ligne, where: Ligne): boolean {
    return Object.entries(where).every(([cle, filtre]) =>
      cle === "OR"
        ? (filtre as Ligne[]).some((f) => correspond(l, f))
        : vrai(l[cle] ?? null, filtre),
    );
  }
  function lire(table: Ligne[], a: Ligne): Ligne[] {
    etat.lectures += 1;
    if (etat.erreur) throw etat.erreur;
    const select = a["select"] as Record<string, unknown>;
    const ordre = [a["orderBy"] ?? []].flat() as Record<string, "asc" | "desc">[];
    return table
      .filter((l) => correspond(l, (a["where"] ?? {}) as Ligne))
      .sort((x, y) => {
        for (const o of ordre) {
          const [cle, sens] = Object.entries(o)[0]!;
          const cmp = String((x[cle] as Date)?.valueOf()).localeCompare(
            String((y[cle] as Date)?.valueOf()),
          );
          if (cmp !== 0) return sens === "asc" ? cmp : -cmp;
        }
        return 0;
      })
      .slice(0, (a["take"] as number | undefined) ?? Infinity)
      .map((l) => Object.fromEntries(Object.keys(select).map((k) => [k, l[k] ?? null])));
  }
  const lecture = (table: () => Ligne[]) => ({
    findMany: vi.fn(async (a: Ligne) => lire(table(), a)),
  });

  const prisma = {
    presentationComplement: {
      ...lecture(() => etat.complements),
      findFirst: vi.fn(async (a: Ligne) => lire(etat.complements, a)[0] ?? null),
      updateMany: vi.fn(async (a: { where: Ligne; data: Ligne }) => {
        const touchees = etat.complements.filter((d) => correspond(d, a.where));
        for (const d of touchees) {
          for (const [cle, v] of Object.entries(a.data)) {
            const ajout = (v as { increment?: number } | null)?.increment;
            d[cle] = ajout ? (d[cle] as number) + ajout : v;
          }
        }
        return { count: touchees.length };
      }),
    },
    presentationEntreprise: lecture(() => etat.presentations),
    presentationEtablissement: lecture(() => etat.etablissements),
    apporteurReseau: {
      // Contresigné avant toute émission : la fiche est « connue active » (ADR 0051 § m).
      findMany: vi.fn(async (a: { where: { id: { in: string[] } } }) =>
        a.where.id.in.map((id) => ({
          id,
          signeParSocieteAt: new Date("2026-01-01T00:00:00.000Z"),
        })),
      ),
    },
    crmReseauSynchro: lecture(() => etat.photos),
    emailOpposition: lecture(() => etat.oppositions),
  };
  return { etat, prisma, alerte: vi.fn(async (_: unknown) => undefined) };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (v?.startsWith("chiffre:") ? v.slice(8) : null),
}));
vi.mock("../alerts", () => ({ alertCrmSync: h.alerte }));
vi.mock("../reseau-apporteur", () => {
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

import {
  ATTENTES_SANS_FICHE_MS,
  balayerComplementsReseau,
  ESSAIS_500_MAX,
  PLAFOND_COMPLEMENTS,
} from "../reseau-complement";
import { CHEMIN_RESEAU_COMPLEMENT, signatureReseau } from "../reseau-signature";

const SECRET = "x".repeat(40);
const BASE = "https://crm.exemple.invalid/api/internal/partners/v1/";
const T0 = new Date("2027-01-05T12:00:00.000Z");
const MINUTE = 60_000;
const JOUR = 24 * 60 * MINUTE;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const presId = (n: number) => `22222222-0000-4000-8000-${String(n).padStart(12, "0")}`;
const appId = (n: number) => `11111111-0000-4000-8000-${String(n).padStart(12, "0")}`;

function cas(
  n: number,
  x: { complement?: object; presentation?: object; apporteur?: object } = {},
) {
  h.etat.complements.push({
    id: id(n),
    presentationId: presId(n),
    apporteurId: appId(n),
    type: "code_postal",
    valeur: "chiffre:38000",
    statut: "valide",
    proposeLe: T0,
    decideLe: T0,
    emisLe: null,
    acquitteLe: null,
    refuseLe: null,
    dernierEssaiLe: null,
    resultat: null,
    dernierCode: null,
    essais: 0,
    ...x.complement,
  });
  h.etat.presentations.push({
    id: presId(n),
    apporteurId: appId(n),
    siren: String(100000000 + n),
    statut: "reservee",
    personneNom: "chiffre:nom",
    apporteur: {
      statut: "signe",
      signeParApporteurAt: T0,
      signeParSocieteAt: T0,
      contratSigneCle: "cle",
      resilieAt: null,
      effaceLe: null,
      ...x.apporteur,
    },
    ...x.presentation,
  });
  h.etat.photos.push({ apporteurId: appId(n), emisLe: T0, acquitteLe: T0, refuseLe: null });
}

const json = (status: number, corps: unknown) => new Response(JSON.stringify(corps), { status });
const ok = (resultat = "entreprise_rapprochee:1_rempli_0_proposee") =>
  json(200, { ok: true, resultat });
const statut = (s: number) => new Response("", { status: s });

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const corpsBrut = (i: number) => fetchMock.mock.calls[i]![1].body as string;
const corps = (i: number) => JSON.parse(corpsBrut(i)) as Record<string, unknown>;
const entetes = (i: number) => fetchMock.mock.calls[i]![1].headers as Record<string, string>;
const ligne = (n = 1) => h.etat.complements.find((d) => d["id"] === id(n))!;
const natures = () => h.alerte.mock.calls.map(([a]) => (a as { nature?: string }).nature);

function passage(decalage = 0) {
  const maintenant = new Date(T0.getTime() + decalage);
  vi.setSystemTime(maintenant);
  return balayerComplementsReseau(maintenant);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  h.etat.complements = [];
  h.etat.presentations = [];
  h.etat.etablissements = [];
  h.etat.photos = [];
  h.etat.oppositions = [];
  h.etat.ecartes = new Set();
  h.etat.essais = new Set();
  h.etat.lectures = 0;
  h.etat.erreur = null;
  h.alerte.mockClear();
  fetchMock.mockReset().mockImplementation(async () => ok());
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("PII_EMPREINTE_SECRET", "secret-de-test");
  vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
  vi.stubEnv("APPORTEUR_COMPLETER_ENVOI_ENABLED", "true");
  vi.stubEnv("CRM_RESEAU_URL", `${BASE}reseau-apporteur-synchro`);
  vi.stubEnv("CRM_RESEAU_KID", "kid-1");
  vi.stubEnv("CRM_RESEAU_SECRET", SECRET);
  for (const m of ["log", "info", "warn", "error"] as const)
    vi.spyOn(console, m).mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("interrupteurs", () => {
  it.each(["CRM_SYNC_ENABLED", "CRM_SYNC_RESEAU_ENABLED", "APPORTEUR_COMPLETER_ENVOI_ENABLED"])(
    "%s éteint : aucune lecture, aucun appel",
    async (nom) => {
      cas(1);
      vi.stubEnv(nom, "");
      await passage();
      expect(h.etat.lectures).toBe(0);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
});

describe("le corps et la signature", () => {
  it("corps exact, clé stable, signature, aucune personne", async () => {
    cas(1);
    await passage();
    expect(fetchMock.mock.calls[0]![0]).toBe(`${BASE}reseau-complement-entreprise`);
    expect(corps(0)).toEqual({
      apporteur_ref: `site:apporteur:${appId(1)}`,
      complement_ref: `site:complement:${id(1)}`,
      emis_le: T0.toISOString(),
      siren: "100000001",
      complements: [{ type: "code_postal", valeur: "38000" }],
    });
    const e = entetes(0);
    expect(e["Idempotency-Key"]).toBe(`site-rc:${id(1)}`);
    expect(e["X-Partners-Signature"]).toBe(
      signatureReseau(
        SECRET,
        e["X-Partners-Timestamp"]!,
        e["Idempotency-Key"]!,
        corpsBrut(0),
        CHEMIN_RESEAU_COMPLEMENT,
      ),
    );
    expect(ligne()).toMatchObject({
      acquitteLe: T0,
      resultat: "entreprise_rapprochee:1_rempli_0_proposee",
      essais: 1,
    });
    await passage(JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("nouvel essai : même corps à l'octet, même clé, horodatage neuf", async () => {
    cas(1);
    fetchMock.mockImplementationOnce(async () => statut(503));
    await passage();
    await passage(10 * MINUTE);
    expect(corpsBrut(1)).toBe(corpsBrut(0));
    expect(entetes(1)["Idempotency-Key"]).toBe(entetes(0)["Idempotency-Key"]);
    expect(entetes(1)["X-Partners-Timestamp"]).not.toBe(entetes(0)["X-Partners-Timestamp"]);
    expect(ligne()["emisLe"]).toEqual(T0);
  });

  it("corps qui changerait : rien ne part, ligne figée et alerte", async () => {
    cas(1);
    fetchMock.mockImplementationOnce(async () => statut(503));
    await passage();
    ligne()["valeur"] = "chiffre:69000";
    await passage(10 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(ligne()).toMatchObject({ dernierCode: "corps_change" });
    expect(ligne()["refuseLe"]).not.toBeNull();
    expect(natures()).toContain("complement_anomalie");
  });

  it("la valeur la plus récente seulement, même si l'ancienne attend", async () => {
    cas(1, { complement: { decideLe: T0 } });
    cas(2, {
      complement: { decideLe: new Date(T0.getTime() + MINUTE), valeur: "chiffre:69000" },
      presentation: { siren: "100000001" },
    });
    await passage(2 * MINUTE);
    await passage(JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(corps(0)["complements"]).toEqual([{ type: "code_postal", valeur: "69000" }]);
  });

  it(`au plus ${PLAFOND_COMPLEMENTS} envois par passage`, async () => {
    for (let n = 1; n <= PLAFOND_COMPLEMENTS + 3; n += 1) cas(n);
    await passage();
    expect(fetchMock).toHaveBeenCalledTimes(PLAFOND_COMPLEMENTS);
  });
});

describe("revérifié au moment d'envoyer", () => {
  it.each<[string, Parameters<typeof cas>[1]]>([
    ["proposition refusée", { complement: { statut: "refuse" } }],
    ["proposition non validée", { complement: { statut: "propose" } }],
    ["valeur effacée", { complement: { valeur: null } }],
    ["présentation démentie", { presentation: { statut: "dementie" } }],
    ["personne effacée", { presentation: { personneNom: "[erased-rgpd-art17]" } }],
    ["présentation d'un autre apporteur", { presentation: { apporteurId: appId(9) } }],
    ["contrat résilié", { apporteur: { resilieAt: T0 } }],
    ["apporteur effacé", { apporteur: { effaceLe: T0 } }],
    ["apporteur suspendu", { apporteur: { statut: "suspendu" } }],
    ["contrat non contresigné", { apporteur: { signeParSocieteAt: null } }],
  ])("%s : rien ne part", async (_nom, x) => {
    cas(1, x);
    await passage();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("effacement demandé, dossier d'essai, apporteur inconnu du CRM : rien ne part", async () => {
    cas(1);
    cas(2);
    cas(3);
    h.etat.ecartes.add(appId(1));
    h.etat.essais.add(appId(2));
    h.etat.photos = h.etat.photos.filter((p) => p["apporteurId"] !== appId(3));
    await passage();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fiche accusée AVANT la contresignature : le CRM la croit « en attente », rien", async () => {
    cas(1);
    h.etat.photos[0]!["emisLe"] = new Date("2025-12-31T00:00:00.000Z");
    await passage();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("effacée entre la préparation et l'envoi de la précédente : ne part pas", async () => {
    cas(1);
    cas(2);
    fetchMock.mockImplementationOnce(async () => {
      ligne(2)["valeur"] = null;
      return ok();
    });
    await passage();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("valeur qui n'est plus acceptée : figée, jamais envoyée", async () => {
    cas(1, { complement: { type: "ville", valeur: "chiffre:M. Exemple" } });
    await passage();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(ligne()["dernierCode"]).toBe("valeur_refusee");
  });
});

describe("chaque réponse du tableau", () => {
  it("429 : arrêt, même clé après une minute", async () => {
    cas(1);
    fetchMock.mockImplementationOnce(async () => statut(429));
    expect((await passage()).arret).toBe("429");
    await passage(MINUTE - 1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await passage(MINUTE);
    expect(corpsBrut(1)).toBe(corpsBrut(0));
  });

  it("503 : arrêt, la ligne reste en attente et repart", async () => {
    cas(1);
    fetchMock.mockImplementationOnce(async () => statut(503));
    expect((await passage()).arret).toBe("503");
    expect(ligne()).toMatchObject({ refuseLe: null, acquitteLe: null });
    await passage(10 * MINUTE);
    expect(ligne()["acquitteLe"]).not.toBeNull();
  });

  it("422 apporteur_inconnu : attend la synchronisation (ou 24 h)", async () => {
    cas(1);
    fetchMock.mockImplementationOnce(async () => json(422, { erreur: "apporteur_inconnu" }));
    await passage();
    await passage(10 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    h.etat.photos[0]!["acquitteLe"] = new Date(T0.getTime() + 11 * MINUTE);
    await passage(12 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(ligne()["acquitteLe"]).not.toBeNull();
  });

  it("422 apporteur_inactif : seulement après une nouvelle photo, jamais au seul délai", async () => {
    cas(1);
    fetchMock.mockImplementationOnce(async () => json(422, { erreur: "apporteur_inactif" }));
    await passage();
    await passage(3 * JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    h.etat.photos[0]!["acquitteLe"] = new Date(T0.getTime() + 4 * JOUR);
    await passage(5 * JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["409 cle_reutilisee", () => json(409, { erreur: "cle_reutilisee" }), "409"],
    ["413", () => statut(413), "413"],
    ["422 corps_invalide", () => json(422, { erreur: "corps_invalide" }), "422"],
  ])("%s : jamais réessayé, alerte", async (_nom, reponse, code) => {
    cas(1);
    fetchMock.mockImplementationOnce(async () => reponse());
    await passage();
    await passage(3 * JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(ligne()["dernierCode"]).toBe(code);
    expect(natures()).toContain("complement_fige");
  });

  it("404 : en attente, sans alerte", async () => {
    cas(1);
    fetchMock.mockImplementation(async () => statut(404));
    await passage();
    await passage(10 * MINUTE);
    expect(ligne()).toMatchObject({ refuseLe: null, acquitteLe: null });
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("200 illisible ou délai dépassé : même corps plus tard", async () => {
    cas(1);
    fetchMock.mockImplementationOnce(async () => new Response("<html>", { status: 200 }));
    expect((await passage()).arret).toBe("200_non_conforme");
    fetchMock.mockImplementationOnce(async () => {
      throw Object.assign(new Error("x"), { name: "TimeoutError" });
    });
    expect((await passage(10 * MINUTE)).arret).toBe("delai");
    await passage(20 * MINUTE);
    expect(corpsBrut(2)).toBe(corpsBrut(0));
  });
});

describe("deux passages en même temps", () => {
  it("un seul appel", async () => {
    cas(1);
    await Promise.all([passage(), passage()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(ligne()["essais"]).toBe(1);
  });
});

describe("ne lève jamais", () => {
  it("table absente : sortie propre ; autre erreur : alerte, aucune valeur au journal", async () => {
    h.etat.erreur = { code: "P2021" };
    expect((await passage()).arret).toBe("table_absente");
    expect(h.alerte).not.toHaveBeenCalled();
    h.etat.erreur = new Error("38000");
    expect((await passage()).arret).toBe("erreur_interne");
    expect(JSON.stringify([h.alerte.mock.calls, vi.mocked(console.warn).mock.calls])).not.toContain(
      "38000",
    );
  });
});

describe("relecture 10C4-A", () => {
  it("500 puis 401 : une ligne par passage, le compte des 500 reste", async () => {
    cas(1);
    fetchMock.mockImplementationOnce(async () => statut(500));
    fetchMock.mockImplementation(async () => statut(401));
    for (let i = 0; i < 3; i += 1) await passage(i * 15 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(ligne()["dernierCode"]).toBe("500:1");
  });

  it("l'empreinte dépend de la clé, et disparaît d'une ligne figée", async () => {
    cas(1);
    fetchMock.mockImplementation(async () => statut(503));
    await passage();
    const avant = ligne()["resultat"];
    expect(avant).toMatch(/^corps:[0-9a-f]{32}$/);
    Object.assign(ligne(), { resultat: null, dernierEssaiLe: null, dernierCode: null });
    vi.stubEnv("PII_EMPREINTE_SECRET", "autre-secret");
    await passage();
    expect(corpsBrut(1)).toBe(corpsBrut(0));
    expect(ligne()["resultat"]).not.toBe(avant);
    fetchMock.mockImplementation(async () => statut(413));
    await passage(15 * MINUTE);
    expect(ligne()).toMatchObject({ dernierCode: "413", resultat: null });
  });

  const recente = { decideLe: new Date(T0.getTime() + MINUTE), valeur: "chiffre:69000" };

  it.each(["contrat résilié", "dossier d'essai"])(
    "%s : sa valeur plus récente ne retient pas la précédente",
    async (motif) => {
      cas(1);
      cas(2, {
        complement: recente,
        presentation: { siren: "100000001" },
        apporteur: motif === "contrat résilié" ? { resilieAt: T0 } : {},
      });
      if (motif !== "contrat résilié") h.etat.essais.add(appId(2));
      await passage(2 * MINUTE);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(corps(0)["complements"]).toEqual([{ type: "code_postal", valeur: "38000" }]);
    },
  );

  it("déjà reçue par le CRM puis contrat résilié : l'ancienne ne l'écrase pas", async () => {
    cas(1);
    cas(2, {
      complement: {
        ...recente,
        acquitteLe: T0,
        resultat: "entreprise_rapprochee:1_rempli_0_proposee",
      },
      presentation: { siren: "100000001" },
      apporteur: { resilieAt: T0 },
    });
    await passage(2 * MINUTE);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("contrat résilié pendant le passage : la suivante ne part pas", async () => {
    cas(1);
    cas(2);
    fetchMock.mockImplementationOnce(async () => {
      (h.etat.presentations[1]!["apporteur"] as Record<string, unknown>)["resilieAt"] = T0;
      return ok();
    });
    await passage();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("réponse 200 : reçu ou rien", () => {
  it.each([
    ["sans ok", { resultat: "entreprise_inconnue" }],
    ["sans résultat", { ok: true }],
    ["erreur sans ok", { resultat: "erreur" }],
    ["résultat inconnu", { ok: true, resultat: "erreur" }],
    ["résultat à rallonge", { ok: true, resultat: "entreprise_rapprochee:1_rempli_0_proposee!" }],
    ["ok faux", { ok: false, resultat: "entreprise_inconnue" }],
  ])("%s : jamais compté comme envoyé", async (_nom, reponse) => {
    cas(1);
    fetchMock.mockImplementationOnce(async () => json(200, reponse));
    const bilan = await passage();
    expect(bilan).toMatchObject({ acquittes: 0, arret: "200_non_conforme" });
    expect(ligne()).toMatchObject({ acquitteLe: null, refuseLe: null });
  });

  it("déjà reçu (réponse rejouée par le CRM) : acquitté", async () => {
    cas(1);
    fetchMock.mockImplementationOnce(
      async () =>
        new Response(
          JSON.stringify({ ok: true, resultat: "entreprise_rapprochee:0_rempli_2_proposee" }),
          { status: 200, headers: { "Idempotent-Replayed": "true" } },
        ),
    );
    expect((await passage()).acquittes).toBe(1);
  });
});

const etablir = (n: number, siret: string) =>
  h.etat.etablissements.push({ presentationId: presId(n), siret });
const LINKEDIN = {
  type: "page_linkedin",
  valeur: "chiffre:https://www.linkedin.com/company/exemple",
};

const UN_ETAB = "10000000100014";
const AUTRE_ETAB = "10000000100022";
const VALEURS = [
  ["adresse", "12 rue des Fleurs"],
  ["code_postal", "38000"],
  ["ville", "Grenoble"],
  ["telephone", "+33476000000"],
];
const CLES = ["apporteur_ref", "complement_ref", "emis_le", "siren", "siret", "complements"];

describe("siret : celui de l'établissement présenté", () => {
  it.each(VALEURS)("%s : siret juste après siren, même corps au nouvel essai", async (type, v) => {
    cas(1, { complement: { type, valeur: `chiffre:${v}` } });
    etablir(1, UN_ETAB);
    fetchMock.mockImplementationOnce(async () => statut(503));
    await passage();
    await passage(10 * MINUTE);
    expect(Object.keys(corps(0))).toEqual(CLES);
    expect(corps(0)).toMatchObject({ siren: "100000001", siret: UN_ETAB });
    expect(corpsBrut(1)).toBe(corpsBrut(0));
    expect(entetes(1)["Idempotency-Key"]).toBe(entetes(0)["Idempotency-Key"]);
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(UN_ETAB);
  });

  it("sans établissement : le siren seul", async () => {
    cas(1);
    await passage();
    expect(corps(0)).not.toHaveProperty("siret");
  });

  it("page LinkedIn d'un établissement : part avec le siren seul", async () => {
    cas(1, { complement: LINKEDIN });
    etablir(1, UN_ETAB);
    await passage();
    expect(corps(0)["siren"]).toBe("100000001");
    expect(corps(0)).not.toHaveProperty("siret");
  });

  it.each([
    ["illisible", "illisible"],
    ["clé de contrôle fausse", "10000000100015"],
    ["d'une autre entreprise", "98765432100015"],
  ])("établissement %s : rien ne part, la ligne reste au site", async (_nom, siret) => {
    cas(1);
    etablir(1, siret);
    await passage();
    await passage(60 * JOUR);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(ligne()).toMatchObject({ statut: "valide", acquitteLe: null, refuseLe: null });
  });

  it("deux établissements d'une entreprise : chacun sa valeur, aucune n'écrase l'autre", async () => {
    cas(1);
    cas(2, {
      complement: { decideLe: new Date(T0.getTime() + MINUTE), valeur: "chiffre:69000" },
      presentation: { siren: "100000001" },
    });
    etablir(1, UN_ETAB);
    etablir(2, AUTRE_ETAB);
    await passage(2 * MINUTE);
    expect([0, 1].map((i) => corps(i)["siret"]).sort()).toEqual([UN_ETAB, AUTRE_ETAB].sort());
  });

  it("valeur remplacée sur le même établissement : la dernière seulement", async () => {
    cas(1);
    cas(2, {
      complement: { decideLe: new Date(T0.getTime() + MINUTE), valeur: "chiffre:69000" },
      presentation: { siren: "100000001" },
    });
    etablir(1, UN_ETAB);
    etablir(2, UN_ETAB);
    await passage(2 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(corps(0)["complements"]).toEqual([{ type: "code_postal", valeur: "69000" }]);
  });

  it("La Poste : un SIRET à la règle de contrôle particulière part", async () => {
    cas(1, { presentation: { siren: "356000000" } });
    etablir(1, "35600000000001");
    await passage();
    expect(corps(0)["siret"]).toBe("35600000000001");
  });

  it("valeur plus récente d'un établissement invalide : ne retient pas celle au siren seul", async () => {
    cas(1, { presentation: { siren: "100000002" } });
    cas(2, { complement: { decideLe: new Date(T0.getTime() + MINUTE) } });
    etablir(2, "illisible");
    await passage(2 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(corps(0)["complement_ref"]).toBe(`site:complement:${id(1)}`);
  });

  it("siren seul et siret : la valeur la plus récente arrive en dernier", async () => {
    cas(2, { presentation: { siren: "100000001" } });
    cas(1, {
      complement: { decideLe: new Date(T0.getTime() + MINUTE), valeur: "chiffre:69000" },
    });
    etablir(1, UN_ETAB);
    await passage(2 * MINUTE);
    expect([0, 1].map((i) => corps(i)["siret"])).toEqual([undefined, UN_ETAB]);
  });

  it("établissement changé entre deux essais : rien ne repart sous la même clé", async () => {
    cas(1);
    etablir(1, UN_ETAB);
    fetchMock.mockImplementationOnce(async () => statut(503));
    await passage();
    h.etat.etablissements[0]!["siret"] = AUTRE_ETAB;
    await passage(10 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(ligne()).toMatchObject({ dernierCode: "corps_change" });
  });

  it("page LinkedIn de deux établissements : la plus récente seulement", async () => {
    cas(1, { complement: LINKEDIN });
    cas(2, {
      complement: { ...LINKEDIN, decideLe: new Date(T0.getTime() + MINUTE) },
      presentation: { siren: "100000001" },
    });
    etablir(1, UN_ETAB);
    etablir(2, AUTRE_ETAB);
    await passage(2 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(corps(0)["complement_ref"]).toBe(`site:complement:${id(2)}`);
  });
});

describe("entreprise inconnue ou fiche à la corbeille : nouvel essai avec une clé neuve", () => {
  const [UN, DEUX] = ATTENTES_SANS_FICHE_MS;
  const cles = () => fetchMock.mock.calls.map((_, i) => entetes(i)["Idempotency-Key"]);

  it.each(["entreprise_inconnue", "fiche_a_la_corbeille"])(
    "%s : essais 2 puis 3, espacés, puis plus rien",
    async (motif) => {
      cas(1);
      fetchMock.mockImplementation(async () => ok(motif));
      await passage();
      await passage(UN - 1);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await passage(UN);
      expect(ligne()).toMatchObject({
        resultat: `${motif}:2`,
        acquitteLe: new Date(T0.getTime() + UN),
      });
      await passage(UN + DEUX - 1);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      await passage(UN + DEUX);
      await passage(UN + DEUX + 365 * JOUR);
      expect(cles()).toEqual([`site-rc:${id(1)}`, `site-rc:${id(1)}:2`, `site-rc:${id(1)}:3`]);
      expect(ligne()["resultat"]).toBe(`${motif}:3`);
    },
  );

  it.each([404, 422, 429, 500, 503, "delai"])(
    "pendant le 2e essai, %s : même clé, même corps ; l'apporteur lit toujours « reçu »",
    async (panne) => {
      cas(1);
      fetchMock.mockImplementationOnce(async () => ok("entreprise_inconnue"));
      await passage();
      fetchMock.mockImplementationOnce(async () => {
        if (panne === "delai") throw Object.assign(new Error("x"), { name: "TimeoutError" });
        return panne === 422 ? json(422, { erreur: "apporteur_inconnu" }) : statut(panne as number);
      });
      await passage(UN);
      expect(ligne()["acquitteLe"]).toEqual(T0);
      await passage(UN + 2 * JOUR);
      expect(cles()).toEqual([`site-rc:${id(1)}`, `site-rc:${id(1)}:2`, `site-rc:${id(1)}:2`]);
      expect(corpsBrut(2)).toBe(corpsBrut(1));
      expect(ligne()["resultat"]).toBe("entreprise_rapprochee:1_rempli_0_proposee");
    },
  );

  it("rapprochée : jamais réessayée", async () => {
    cas(1);
    await passage();
    await passage(365 * JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("effacement demandé et contrat terminé : la ligne est close, rien d'effacé", () => {
  const marque = (hash: string) =>
    h.etat.oppositions.push({ emailHash: hash, effacementDemandeLe: T0 });
  const close = (code: string, n = 1) => {
    expect(fetchMock).not.toHaveBeenCalled();
    expect(ligne(n)).toMatchObject({ dernierCode: code, valeur: expect.any(String) });
    expect(ligne(n)["refuseLe"]).not.toBeNull();
  };

  it("la personne présentée, par son e-mail", async () => {
    cas(1, { presentation: { personneEmailHash: "h1" } });
    marque("h1");
    await passage();
    close("effacement");
  });

  it("un téléphone : le numéro d'une personne effacée, vue sur une autre présentation", async () => {
    cas(1, { complement: { type: "telephone", valeur: "chiffre:+33123456789" } });
    h.etat.presentations.push({
      id: presId(9),
      siren: "999999999",
      personneEmailHash: "h9",
      personneTelephone: "chiffre:01 23 45 67 89",
    });
    marque("h9");
    await passage();
    close("effacement");
  });

  it("l'apporteur lui-même", async () => {
    cas(1);
    h.etat.ecartes = new Set([appId(1)]);
    await passage();
    close("effacement");
  });

  it("contrat terminé", async () => {
    cas(1, { apporteur: { statut: "resilie", resilieAt: T0 } });
    await passage();
    close("apporteur_termine");
  });

  it("relu avant un renvoi : effacement demandé après le 1er essai, le 2e ne part pas", async () => {
    cas(1, { presentation: { personneEmailHash: "h1" } });
    fetchMock.mockImplementationOnce(async () => ok("entreprise_inconnue"));
    await passage();
    marque("h1");
    await passage(ATTENTES_SANS_FICHE_MS[0] + MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(ligne()).toMatchObject({ dernierCode: "effacement", resultat: "entreprise_inconnue" });
  });

  it("une autre personne effacée ne retient rien", async () => {
    cas(1, { presentation: { personneEmailHash: "h1" } });
    marque("h2");
    await passage();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("pannes répétées", () => {
  it("401 : une seule ligne d'essai par passage, sans attendre 24 h", async () => {
    cas(1);
    cas(2);
    fetchMock.mockImplementation(async () => statut(401));
    await passage();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await passage(10 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fetchMock.mockImplementation(async () => ok());
    await passage(20 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("500 répétés : jamais figée, un essai par jour, équipe prévenue", async () => {
    cas(1);
    fetchMock.mockImplementation(async () => statut(500));
    for (let i = 0; i < ESSAIS_500_MAX; i += 1) await passage(i * 10 * MINUTE);
    expect(ligne()["refuseLe"]).toBeNull();
    expect(natures()).toContain("complement_500");
    const apres = ESSAIS_500_MAX * 10 * MINUTE;
    await passage(apres);
    expect(fetchMock).toHaveBeenCalledTimes(ESSAIS_500_MAX);
    fetchMock.mockImplementation(async () => ok());
    await passage(apres + JOUR);
    expect(fetchMock).toHaveBeenCalledTimes(ESSAIS_500_MAX + 1);
    expect(ligne()["acquitteLe"]).not.toBeNull();
  });
});
