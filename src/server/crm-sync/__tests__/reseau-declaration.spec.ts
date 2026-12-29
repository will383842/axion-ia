// Envoi au CRM des déclarations d'entreprise (éteint par défaut). Aucune donnée réelle.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  type Ligne = Record<string, unknown>;
  const etat = {
    presentations: [] as Ligne[],
    coordonnees: [] as Ligne[],
    etablissements: [] as Ligne[],
    apporteurs: [] as Ligne[],
    changements: [] as Ligne[],
    oppositions: [] as Ligne[],
    photos: [] as Ligne[],
    suivis: [] as Ligne[],
    dementis: [] as Ligne[],
    rebonds: [] as Ligne[],
    lectures: 0,
    /** Panne d'une table : lève à la lecture. */
    panne: null as null | { table: string; erreur: unknown },
    /** Panne de la lecture d'UNE adresse au registre d'opposition. */
    panneOpposition: false,
    /** Panne de la lecture du rebond dur d'une adresse. */
    panneRebond: false,
  };

  function vrai(valeur: unknown, filtre: unknown): boolean {
    if (filtre instanceof Date)
      return valeur instanceof Date && valeur.getTime() === filtre.getTime();
    if (filtre === null || typeof filtre !== "object") return valeur === filtre;
    const f = filtre as Record<string, unknown>;
    if ("not" in f) return (valeur ?? null) !== f["not"];
    if ("in" in f) return (f["in"] as unknown[]).includes(valeur);
    if ("gt" in f) return (valeur as string) > (f["gt"] as string);
    if ("gte" in f) return valeur != null && (valeur as Date) >= (f["gte"] as Date);
    if ("lte" in f) return valeur != null && (valeur as Date) <= (f["lte"] as Date);
    return false;
  }
  function correspond(l: Ligne, where: Record<string, unknown>): boolean {
    return Object.entries(where).every(([cle, filtre]) =>
      cle === "OR"
        ? (filtre as Record<string, unknown>[]).some((w) => correspond(l, w))
        : // Filtre sur la relation `apporteur` : joué sur la fiche jointe.
          cle === "apporteur"
          ? correspond(
              etat.apporteurs.find((a) => a["id"] === l["apporteurId"]) ?? {},
              filtre as Record<string, unknown>,
            )
          : vrai(l[cle] ?? null, filtre),
    );
  }
  function projeter(l: Ligne, select: Record<string, unknown>): Ligne {
    return Object.fromEntries(
      Object.entries(select).map(([k, v]) => {
        if (k === "apporteur") {
          const fiche = etat.apporteurs.find((a) => a["id"] === l["apporteurId"]) ?? {};
          return [k, projeter(fiche, (v as { select: Record<string, unknown> }).select)];
        }
        return [k, l[k] ?? null];
      }),
    );
  }
  function lire(nom: string, table: Ligne[], a: Record<string, unknown>, cle: string): Ligne[] {
    etat.lectures += 1;
    if (etat.panne?.table === nom) throw etat.panne.erreur;
    return table
      .filter((l) => correspond(l, (a["where"] ?? {}) as Record<string, unknown>))
      .sort((x, y) => String(x[cle]).localeCompare(String(y[cle])))
      .slice(0, (a["take"] as number | undefined) ?? Infinity)
      .map((l) => projeter(l, a["select"] as Record<string, unknown>));
  }
  const table = (nom: keyof typeof etat, cle: string) => ({
    findMany: vi.fn(async (a: Record<string, unknown>) => lire(nom, etat[nom] as Ligne[], a, cle)),
  });

  const prisma = {
    presentationEntreprise: table("presentations", "id"),
    presentationCoordonnees: table("coordonnees", "presentationId"),
    presentationEtablissement: table("etablissements", "presentationId"),
    apporteurReseau: table("apporteurs", "id"),
    apporteurChangementEmail: table("changements", "apporteurId"),
    crmReseauSynchro: table("photos", "apporteurId"),
    emailLog: {
      findMany: vi.fn(async (a: Record<string, unknown>) => {
        // Lecture par adresses : même panne que la lecture d'une seule adresse.
        if (etat.panneRebond && "recipient" in (a["where"] as Ligne))
          throw new Error("base indisponible");
        return lire("rebonds", etat.rebonds, a, "entityId");
      }),
      // Lecture « rebond dur » d'une adresse (`lireRebondDur`).
      findFirst: vi.fn(async (a: { where: Ligne }) => {
        etat.lectures += 1;
        if (etat.panneRebond) throw new Error("base indisponible");
        const l = etat.rebonds.find((r) => correspond(r, a.where));
        return l ? { bouncedAt: l["bouncedAt"] ?? null } : null;
      }),
    },
    // Aucun e-mail écrit à la main ici (`rebond-email-manuel.spec.ts` les couvre).
    emailManuel: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
    },
    empreinteInterdite: { findMany: vi.fn(async () => []) },
    emailOpposition: {
      ...table("oppositions", "emailHash"),
      findUnique: vi.fn(async (a: { where: { emailHash: string } }) => {
        etat.lectures += 1;
        if (etat.panneOpposition) throw new Error("base indisponible");
        const l = etat.oppositions.find((o) => o["emailHash"] === a.where.emailHash);
        return l ? { id: "x" } : null;
      }),
    },
    // Pour l'enchaînement jusqu'au démenti.
    crmReseauDementi: {
      ...table("dementis", "presentationId"),
      updateMany: vi.fn(async (a: { where: Ligne; data: Ligne }) => {
        const cibles = etat.dementis.filter((d) => correspond(d, a.where));
        for (const l of cibles) {
          const { essais, ...reste } = a.data;
          Object.assign(l, reste);
          if (essais) l["essais"] = (l["essais"] as number) + 1;
        }
        return { count: cibles.length };
      }),
    },
    crmReseauDeclarationSynchro: {
      ...table("suivis", "presentationId"),
      upsert: vi.fn(async (a: { where: Ligne; create: Ligne; update: Ligne }) => {
        const l = etat.suivis.find((s) => s["presentationId"] === a.where["presentationId"]);
        if (!l) etat.suivis.push({ essais: 0, ...a.create });
        else Object.assign(l, a.update);
      }),
      create: vi.fn(async (a: { data: Ligne }) => {
        if (etat.suivis.some((s) => s["presentationId"] === a.data["presentationId"]))
          throw Object.assign(new Error("unique"), { code: "P2002" });
        etat.suivis.push({ essais: 0, ...a.data });
      }),
      updateMany: vi.fn(async (a: { where: Ligne; data: Ligne }) => {
        const cibles = etat.suivis.filter((s) => correspond(s, a.where));
        for (const l of cibles) {
          const { essais, ...reste } = a.data;
          Object.assign(l, reste);
          if (essais) l["essais"] = (l["essais"] as number) + 1;
        }
        return { count: cibles.length };
      }),
      update: vi.fn(async (a: { where: Ligne; data: Ligne }) => {
        const l = etat.suivis.find((s) => s["presentationId"] === a.where["presentationId"]);
        Object.assign(l!, a.data);
      }),
    },
  };
  return { etat, prisma, alerte: vi.fn(async (_: unknown) => undefined) };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("../alerts", () => ({ alertCrmSync: h.alerte }));

import { hashEmailForLookup } from "@/lib/security/email-hash";
/** Marque posée par l'effacement (constante non exportée de `instantane-declaration`). */
const MARQUE_EFFACEMENT = "[erased-rgpd-art17]";

import {
  CHEMIN_URL_RESEAU,
  PLANCHER_DECLARATIONS,
  configReseauDeclaration,
  dateDeclarationsDepuis,
} from "../config";
import {
  BUDGET_DECLARATIONS_MS,
  DELAI_APRES_PRISE_DE_CONTACT_MS,
  DELAI_DECLARATION_MS,
  PLAFOND_DECLARATIONS,
  balayerDeclarationsReseau,
} from "../reseau-declaration";
import { balayerDementisReseau } from "../reseau-dementi";
import { CHEMIN_RESEAU_DECLARATION, signatureReseau } from "../reseau-signature";

const SECRET = "x".repeat(40);
const URL_PHOTO = `https://crm.exemple.invalid${CHEMIN_URL_RESEAU}`;
const URL_DECLARATION = `https://crm.exemple.invalid${CHEMIN_RESEAU_DECLARATION}`;
const DEPUIS = "2027-01-01T00:00:00+01:00";
const CONTACT = new Date("2027-01-05T10:00:00.000Z");
const T0 = new Date("2027-01-05T12:00:00.000Z");
const HEURE = 3_600_000;
const SIREN = "732829320";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const APPORTEUR = id(900);
const adresse = (n: number) => `contact${n}@exemple.invalid`;

/** L'e-mail de prise de contact RÉELLEMENT parti, deux heures avant le passage. */
function courriel(n: number, x: Record<string, unknown> = {}) {
  return {
    entityId: id(n),
    recipient: adresse(n),
    template: "entreprise-prise-de-contact-apporteur",
    entityType: "PresentationEntreprise",
    status: "sent",
    sentAt: new Date("2027-01-05T10:00:00.000Z"),
    bounceType: null,
    ...x,
  };
}

function presentation(n: number, x: Record<string, unknown> = {}) {
  return {
    id: id(n),
    apporteurId: APPORTEUR,
    siren: SIREN,
    denomination: "Société Exemple",
    personneNom: "Claude Essai",
    personneFonction: "Direction",
    personneEmail: adresse(n),
    personneTelephone: "+33100000000",
    besoin: "SENTINELLE_BESOIN",
    note: "SENTINELLE_NOTE",
    statut: "reservee",
    contactEnvoyeAt: CONTACT,
    ...x,
  };
}

function apporteur(x: Record<string, unknown> = {}) {
  return {
    id: APPORTEUR,
    statut: "signe",
    signeParApporteurAt: new Date("2026-03-01T10:00:00Z"),
    signeParSocieteAt: new Date("2026-03-02T10:00:00Z"),
    contratSigneCle: "SENTINELLE_CLE",
    siren: "552100554",
    nom: "Durand",
    email: "apporteur@exemple.invalid",
    noteInterne: null,
    emailHash: "SENTINELLE_EMPREINTE",
    iban: "SENTINELLE_IBAN",
    ...x,
  };
}

const json = (status: number, corps: unknown) => new Response(JSON.stringify(corps), { status });
const RESULTAT = "entreprise_creee:contact_cree";
const cree = () => json(200, { ok: true, resultat: RESULTAT });

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const appel = (i: number) => {
  const [url, init] = fetchMock.mock.calls[i]!;
  return { url, corps: init.body as string, entetes: init.headers as Record<string, string> };
};
const suivi = (n: number) => h.etat.suivis.find((s) => s["presentationId"] === id(n))!;
const alertes = () =>
  h.alerte.mock.calls.map(([a]) => a as { kind: string; nature?: string; detail?: string });

function passage(decalage = 0) {
  const maintenant = new Date(T0.getTime() + decalage);
  vi.setSystemTime(maintenant);
  return balayerDeclarationsReseau(maintenant);
}

let journaux: ReturnType<typeof vi.spyOn>[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  h.etat.presentations = [presentation(1)];
  h.etat.coordonnees = [];
  h.etat.etablissements = [];
  h.etat.apporteurs = [apporteur()];
  h.etat.changements = [];
  h.etat.oppositions = [];
  h.etat.photos = [
    { apporteurId: APPORTEUR, emisLe: CONTACT, acquitteLe: CONTACT, refuseLe: null },
  ];
  h.etat.suivis = [];
  h.etat.dementis = [];
  h.etat.rebonds = Array.from({ length: 501 }, (_, i) => courriel(i + 1));
  h.etat.lectures = 0;
  h.etat.panne = null;
  h.etat.panneOpposition = false;
  h.etat.panneRebond = false;
  h.alerte.mockClear();
  fetchMock.mockReset().mockImplementation(async () => cree());
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_DECLARATIONS_ENABLED", "true");
  vi.stubEnv("CRM_RESEAU_DECLARATIONS_DEPUIS", DEPUIS);
  vi.stubEnv("CRM_RESEAU_URL", URL_PHOTO);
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

describe("drapeaux, configuration, date", () => {
  it.each([
    ["CRM_SYNC_RESEAU_DECLARATIONS_ENABLED", "false"],
    ["CRM_SYNC_RESEAU_DECLARATIONS_ENABLED", ""],
    ["CRM_SYNC_RESEAU_ENABLED", "false"],
    ["CRM_SYNC_ENABLED", "false"],
  ])("%s=%s : zéro lecture, zéro envoi, zéro alerte", async (cle, valeur) => {
    vi.stubEnv(cle, valeur);
    await passage();
    expect(h.etat.lectures).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it.each([
    ["absente", ""],
    ["illisible", "demain"],
    ["sans fuseau", "2027-01-01T00:00:00"],
    ["jour impossible", "2027-02-30T00:00:00Z"],
    ["antérieure au plancher", "2026-12-22T22:59:59Z"],
  ])("date %s : zéro lecture, une alerte", async (_nom, valeur) => {
    vi.stubEnv("CRM_RESEAU_DECLARATIONS_DEPUIS", valeur);
    expect(dateDeclarationsDepuis()).toBeNull();
    expect((await passage()).arret).toBe("date");
    expect(h.etat.lectures).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(alertes()).toEqual([
      { kind: "reseau_canal", nature: "declarations_date", detail: "date" },
    ]);
  });

  it("le plancher lui-même est admis", () => {
    vi.stubEnv("CRM_RESEAU_DECLARATIONS_DEPUIS", "2026-12-23T00:00:00+01:00");
    expect(dateDeclarationsDepuis()).toEqual(PLANCHER_DECLARATIONS);
    expect(PLANCHER_DECLARATIONS.toISOString()).toBe("2026-12-22T23:00:00.000Z");
  });

  it("l'URL est celle de la photo, dernier segment remplacé", async () => {
    expect(configReseauDeclaration()).toEqual({
      url: URL_DECLARATION,
      kid: "kid-1",
      secret: SECRET,
    });
    vi.stubEnv("CRM_RESEAU_URL", "");
    expect(configReseauDeclaration()).toBeNull();
    expect((await passage()).arret).toBe("configuration");
    expect(h.etat.lectures).toBe(0);
  });
});

describe("envoi", () => {
  it("un contact postérieur à la date : un envoi exact, puis plus rien", async () => {
    h.etat.coordonnees = [
      {
        presentationId: id(1),
        personnePrenom: "Claude",
        personneNomFamille: "Essai",
        adresse: "1 rue de l'Exemple",
      },
    ];
    h.etat.etablissements = [{ presentationId: id(1), siret: `${SIREN}00074` }];
    expect(await passage()).toMatchObject({ envoyes: 1, acquittes: 1, arret: null });

    const { url, corps, entetes } = appel(0);
    expect(url).toBe(URL_DECLARATION);
    expect(JSON.parse(corps)).toEqual({
      apporteur_ref: `site:apporteur:${APPORTEUR}`,
      declaration_ref: `site:presentation:${id(1)}`,
      emis_le: T0.toISOString(),
      information_version: "information-article-14/v5",
      entreprise: {
        siren: SIREN,
        siret: `${SIREN}00074`,
        denomination: "Société Exemple",
        address: "1 rue de l'Exemple",
      },
      contact: {
        prenom: "Claude",
        nom: "Essai",
        email: adresse(1),
        telephone: "+33100000000",
        fonction: "Direction",
      },
    });
    expect(corps).not.toContain("SENTINELLE");
    expect(entetes["Idempotency-Key"]).toMatch(new RegExp(`^site-rd:${id(1)}:[0-9a-f]{32}$`));
    expect(entetes["X-Partners-Signature"]).toBe(
      signatureReseau(
        SECRET,
        entetes["X-Partners-Timestamp"]!,
        entetes["Idempotency-Key"]!,
        corps,
        CHEMIN_RESEAU_DECLARATION,
      ),
    );
    expect(suivi(1)).toMatchObject({
      emisLe: T0,
      resultat: RESULTAT,
      dernierCode: "200",
      essais: 1,
    });
    expect(suivi(1)["acquitteLe"]).toBeInstanceOf(Date);

    expect(await passage(HEURE)).toMatchObject({ envoyes: 0 });
    // Fiche modifiée après acquittement : jamais renvoyée.
    h.etat.presentations[0]!["denomination"] = "Autre nom";
    await passage(30 * 24 * HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("`emis_le` est écrit AVANT l'appel", async () => {
    fetchMock.mockImplementation(async () => {
      expect(suivi(1)).toMatchObject({ emisLe: T0, essais: 1 });
      return cree();
    });
    expect((await passage()).acquittes).toBe(1);
  });

  it("délai dépassé puis reprise : même corps, même clé", async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new Error("x"), { name: "TimeoutError" }));
    expect(await passage()).toMatchObject({ envoyes: 1, acquittes: 0, arret: "delai" });
    expect(await passage(HEURE)).toMatchObject({ acquittes: 1, arret: null });
    expect(appel(1).corps).toBe(appel(0).corps);
    expect(appel(1).entetes["Idempotency-Key"]).toBe(appel(0).entetes["Idempotency-Key"]);
    expect(suivi(1)).toMatchObject({ essais: 2, emisLe: T0 });
  });

  it("fiche modifiée avant tout acquittement : même `emis_le`, nouvelle clé", async () => {
    fetchMock.mockResolvedValueOnce(json(503, {}));
    await passage();
    h.etat.presentations[0]!["denomination"] = "Autre nom";
    await passage(HEURE);
    expect(JSON.parse(appel(1).corps).emis_le).toBe(T0.toISOString());
    expect(appel(1).entetes["Idempotency-Key"]).not.toBe(appel(0).entetes["Idempotency-Key"]);
  });

  it("422 : nouvel essai après 24 h seulement, et la suivante part", async () => {
    h.etat.presentations = [presentation(1), presentation(2), presentation(3), presentation(4)];
    fetchMock
      .mockResolvedValueOnce(json(422, {}))
      .mockResolvedValueOnce(json(422, {}))
      .mockResolvedValueOnce(json(422, {}));
    expect(await passage()).toMatchObject({ envoyes: 4, refus: 3, acquittes: 1, arret: null });
    expect(suivi(1)).toMatchObject({ dernierCode: "422" });
    expect(await passage(23 * HEURE)).toMatchObject({ envoyes: 0 });
    expect(await passage(25 * HEURE)).toMatchObject({ envoyes: 3, acquittes: 3 });
    expect(alertes()).toContainEqual({
      kind: "reseau_refus",
      nature: "declaration_refus",
      count: 3,
      detail: "déclarations refusées (422) : 3",
    });
  });

  it("422 « apporteur_inactif » : réessai après 24 h à l'identique, sans alerte", async () => {
    fetchMock.mockResolvedValueOnce(json(422, { erreur: "apporteur_inactif" }));
    expect(await passage()).toMatchObject({ envoyes: 1, refus: 0, inactifs: 1, arret: null });
    expect(suivi(1)).toMatchObject({ dernierCode: "422" });
    expect(alertes()).toEqual([]);
    expect(await passage(23 * HEURE)).toMatchObject({ envoyes: 0 });
    expect(await passage(25 * HEURE)).toMatchObject({ acquittes: 1 });
    expect(appel(1).corps).toBe(appel(0).corps);
    expect(appel(1).entetes["Idempotency-Key"]).toBe(appel(0).entetes["Idempotency-Key"]);
  });

  it.each([
    ["apporteur_inconnu", { erreur: "apporteur_inconnu" }],
    ["champ « error »", { error: "apporteur_inactif" }],
    ["sans code", {}],
  ])("422 %s : toujours signalé", async (_nom, corps) => {
    fetchMock.mockResolvedValueOnce(json(422, corps));
    expect(await passage()).toMatchObject({ refus: 1, inactifs: 0 });
    expect(alertes().map((a) => a.nature)).toEqual(["declaration_refus"]);
  });

  it("409 : figée, alerte, plus aucun essai même si la fiche change", async () => {
    fetchMock.mockResolvedValueOnce(json(409, { erreur: "cle_reutilisee" }));
    expect(await passage()).toMatchObject({ envoyes: 1, conflits: 1, arret: null });
    expect(suivi(1)).toMatchObject({ dernierCode: "409" });
    expect(suivi(1)["refuseLe"]).toBeInstanceOf(Date);
    h.etat.presentations[0]!["denomination"] = "Autre nom";
    await passage(30 * 24 * HEURE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(alertes().map((a) => a.nature)).toContain("declaration_conflit");
  });

  it.each([
    [429, "429"],
    [401, "401"],
    [503, "503"],
    [418, "http_autre"],
  ])("réponse %i : arrêt du passage, reprise ensuite", async (statut, code) => {
    h.etat.presentations = [presentation(1), presentation(2)];
    fetchMock.mockResolvedValueOnce(json(statut, {}));
    expect(await passage()).toMatchObject({ envoyes: 1, arret: code });
    expect(suivi(1)).toMatchObject({ dernierCode: code });
    expect(await passage(HEURE)).toMatchObject({ envoyes: 2, acquittes: 2 });
  });

  it("200 non conforme : pas d'acquittement, reprise ensuite", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 200 }));
    expect((await passage()).arret).toBe("200_non_conforme");
    expect(suivi(1)["acquitteLe"]).toBeUndefined();
    expect((await passage(HEURE)).acquittes).toBe(1);
  });

  it("la jamais essayée part avant celle qui a échoué", async () => {
    h.etat.presentations = [presentation(1), presentation(2)];
    fetchMock.mockResolvedValueOnce(json(413, {}));
    expect(await passage()).toMatchObject({ envoyes: 1, arret: "413" });
    expect(await passage(HEURE)).toMatchObject({ envoyes: 2, acquittes: 2 });
    expect(appel(1).corps).toContain(id(2));
    expect(appel(2).corps).toContain(id(1));
  });

  it.each([
    "fiche_a_la_corbeille",
    "entreprise_creee:sans_contact",
    "entreprise_creee:contact_cree",
    "entreprise_creee:contact_rapproche",
    "entreprise_creee:contact_oppose",
    "entreprise_creee:contact_a_la_corbeille",
    "entreprise_creee:contact_sans_nom",
    "entreprise_rapprochee:sans_contact",
    "entreprise_rapprochee:contact_cree",
    "entreprise_rapprochee:contact_rapproche",
    "entreprise_rapprochee:contact_oppose",
    "entreprise_rapprochee:contact_a_la_corbeille",
    "entreprise_rapprochee:contact_sans_nom",
  ])("200 « %s » : acquittée, définitif", async (resultat) => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: true, resultat }));
    expect(await passage()).toMatchObject({ envoyes: 1, acquittes: 1, arret: null });
    expect(suivi(1)).toMatchObject({ resultat, dernierCode: "200" });
    expect(await passage(25 * HEURE)).toMatchObject({ envoyes: 0 });
    expect(alertes()).toEqual([]);
  });

  it.each(["ignore", "cree", "entreprise_creee", "texte libre du CRM", null])(
    "200 au résultat inconnu (%s) : « autre », acquittée, jamais renvoyée",
    async (resultat) => {
      fetchMock.mockResolvedValueOnce(json(200, { ok: true, resultat }));
      expect(await passage()).toMatchObject({ envoyes: 1, acquittes: 1, arret: null });
      expect(suivi(1)).toMatchObject({ resultat: "autre", dernierCode: "200" });
      expect(suivi(1)["acquitteLe"]).toBeInstanceOf(Date);
      expect(await passage(25 * HEURE)).toMatchObject({ envoyes: 0 });
      expect(alertes()).toEqual([]);
    },
  );

  it("20 envois au plus par passage, les jamais essayées d'abord", async () => {
    h.etat.presentations = Array.from({ length: 25 }, (_, i) => presentation(i + 1));
    expect(PLAFOND_DECLARATIONS).toBe(20);
    expect((await passage()).envoyes).toBe(20);
    expect((await passage(HEURE)).envoyes).toBe(5);
  });

  it("budget de temps : aucun envoi ne commence s'il peut le dépasser", async () => {
    h.etat.presentations = Array.from({ length: 10 }, (_, i) => presentation(i + 1));
    fetchMock.mockImplementation(async () => {
      vi.setSystemTime(new Date(Date.now() + DELAI_DECLARATION_MS));
      return cree();
    });
    expect(BUDGET_DECLARATIONS_MS).toBe(60_000);
    expect((await passage()).envoyes).toBe(6);
  });

  it("plus de 500 présentations : la pagination les voit toutes", async () => {
    h.etat.presentations = Array.from({ length: 501 }, (_, i) =>
      presentation(i + 1, i < 500 ? { siren: "552100554" } : {}),
    );
    expect((await passage()).envoyes).toBe(1);
  });
});

describe("nouvel essai après un refus : l'ancien refus est effacé", () => {
  const refus = () => json(422, {});
  const perdue = () => Promise.reject(Object.assign(new Error("x"), { name: "TimeoutError" }));

  async function dementir() {
    h.etat.presentations[0]!["statut"] = "dementie";
    h.etat.dementis = [
      {
        presentationId: id(1),
        dementiPar: "entreprise",
        confirmeLe: T0,
        emisLe: null,
        acquitteLe: null,
        refuseLe: null,
        dernierCode: null,
        dernierEssaiLe: null,
        essais: 0,
      },
    ];
    vi.stubEnv("CRM_SYNC_RESEAU_DEMENTIS_ENABLED", "true");
    fetchMock.mockImplementation(async () =>
      json(200, { ok: true, resultat: "presentation_dementie" }),
    );
    return balayerDementisReseau(new Date());
  }

  it("422, puis réponse perdue : le démenti part", async () => {
    fetchMock.mockImplementationOnce(async () => refus()).mockImplementationOnce(perdue);
    await passage();
    expect((await passage(25 * HEURE)).arret).toBe("delai");
    expect(await dementir()).toMatchObject({ envoyes: 1, acquittes: 1 });
  });

  it("422 puis 422 : le refus est reposé, même délai, et le démenti ne part pas", async () => {
    fetchMock.mockImplementation(async () => refus());
    await passage();
    expect(await passage(25 * HEURE)).toMatchObject({ refus: 1 });
    expect(suivi(1)["refuseLe"]).toEqual(new Date(T0.getTime() + 25 * HEURE));
    expect(await passage(48 * HEURE)).toMatchObject({ envoyes: 0 });
    expect(await passage(50 * HEURE)).toMatchObject({ envoyes: 1 });
    expect(await dementir()).toMatchObject({ envoyes: 0 });
  });

  it("422, réponse perdue, puis réussite : même corps et même clé", async () => {
    fetchMock.mockImplementationOnce(async () => refus()).mockImplementationOnce(perdue);
    await passage();
    await passage(25 * HEURE);
    expect(suivi(1)["refuseLe"]).toBeNull();
    expect(await passage(26 * HEURE)).toMatchObject({ envoyes: 1, acquittes: 1 });
    expect(appel(2).corps).toBe(appel(0).corps);
    expect(appel(2).entetes["Idempotency-Key"]).toBe(appel(0).entetes["Idempotency-Key"]);
    expect(await passage(60 * HEURE)).toMatchObject({ envoyes: 0 });
  });

  it("422 puis 409 : figée", async () => {
    fetchMock
      .mockImplementationOnce(async () => refus())
      .mockImplementationOnce(async () => json(409, {}));
    await passage();
    expect(await passage(25 * HEURE)).toMatchObject({ conflits: 1 });
    expect(suivi(1)["refuseLe"]).toBeInstanceOf(Date);
    expect(await passage(30 * 24 * HEURE)).toMatchObject({ envoyes: 0 });
    expect(await dementir()).toMatchObject({ envoyes: 0 });
  });
});

describe("ce qui ne part pas", () => {
  const rien = async () => {
    const bilan = await passage();
    expect(fetchMock).not.toHaveBeenCalled();
    return bilan;
  };

  it("contact antérieur à la date", async () => {
    h.etat.presentations[0]!["contactEnvoyeAt"] = new Date("2026-12-31T22:59:59Z");
    await rien();
  });

  it.each(["dementie", "deja_connue", "hors_champ", "terminee"])("statut %s", async (statut) => {
    h.etat.presentations[0]!["statut"] = statut;
    await rien();
  });

  it("personne au registre d'opposition", async () => {
    h.etat.oppositions = [{ emailHash: hashEmailForLookup(adresse(1)) }];
    await rien();
  });

  it("lecture d'opposition en échec : aucun envoi, même des autres", async () => {
    h.etat.presentations = [presentation(1), presentation(2)];
    h.etat.panneOpposition = true;
    expect((await rien()).arret).toBe("oppositions_illisibles");
    expect(alertes()).toContainEqual({
      kind: "reseau_canal",
      nature: "declarations_oppositions",
      detail: "oppositions_illisibles",
    });
  });

  it("lecture de la mise à l'écart en échec : aucun envoi", async () => {
    h.etat.panne = { table: "changements", erreur: new Error("base") };
    expect((await rien()).arret).toBe("oppositions_illisibles");
  });

  it("prise de contact en rebond définitif", async () => {
    h.etat.rebonds = [courriel(1, { bounceType: "hard" })];
    await rien();
  });

  it("apporteur écarté (demande d'effacement)", async () => {
    h.etat.oppositions = [{ emailHash: "SENTINELLE_EMPREINTE", effacementDemandeLe: T0 }];
    await rien();
  });

  it.each([
    ["non contresigné", { signeParSocieteAt: null }],
    ["non signé", { signeParApporteurAt: null }],
    ["sans contrat signé", { contratSigneCle: null }],
    ["résilié", { statut: "resilie" }],
  ])("apporteur %s", async (_nom, x) => {
    h.etat.apporteurs = [apporteur(x)];
    await rien();
  });

  it.each([
    ["jamais acquittée", []],
    [
      "accusée avant la contresignature (le CRM la croit « en attente »)",
      [
        {
          apporteurId: APPORTEUR,
          emisLe: new Date("2026-03-01T10:00:00Z"),
          acquitteLe: CONTACT,
          refuseLe: null,
        },
      ],
    ],
    [
      "sans acquittement",
      [{ apporteurId: APPORTEUR, emisLe: null, acquitteLe: null, refuseLe: null }],
    ],
    [
      "refusée",
      [{ apporteurId: APPORTEUR, emisLe: CONTACT, acquitteLe: CONTACT, refuseLe: CONTACT }],
    ],
  ])("photo de l'apporteur %s", async (_nom, photos) => {
    h.etat.photos = photos;
    await rien();
  });

  it("même SIREN que l'apporteur", async () => {
    h.etat.apporteurs = [apporteur({ siren: SIREN })];
    await rien();
  });

  it("anomalie : code fermé enregistré, alerte, rien n'est envoyé", async () => {
    h.etat.presentations[0]!["personneEmail"] = "pas une adresse";
    expect(await rien()).toMatchObject({ anomalies: 1 });
    expect(suivi(1)).toMatchObject({
      resultat: "anomalie",
      dernierCode: "anomalie_invalide",
    });
    expect(suivi(1)["emisLe"]).toBeUndefined();
    expect(alertes().map((a) => a.nature)).toContain("declaration_anomalie");
  });

  it("valeur indéchiffrable : anomalie, les autres partent", async () => {
    vi.stubEnv("PII_ENCRYPTION_KEY", "a".repeat(64));
    h.etat.presentations = [presentation(1, { personneNom: "enc:v1:abîmé" }), presentation(2)];
    expect(await passage()).toMatchObject({ anomalies: 1, acquittes: 1 });
    expect(suivi(1)).toMatchObject({ dernierCode: "anomalie_illisible" });
  });
});

describe("base et journaux", () => {
  it.each([
    ["suivis", "P2021"],
    ["coordonnees", "P2022"],
  ])("%s en %s : arrêt « table_absente », zéro envoi, sans alerte", async (table, code) => {
    h.etat.panne = { table, erreur: Object.assign(new Error("x"), { code }) };
    expect((await passage()).arret).toBe("table_absente");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("aucune valeur, aucun identifiant ni secret dans les journaux et les alertes", async () => {
    h.etat.presentations = [presentation(1), presentation(2, { personneEmail: "x" })];
    fetchMock.mockResolvedValueOnce(json(422, { message: "SENTINELLE_CRM" }));
    await passage();
    const tout = JSON.stringify([
      journaux.map((j) => j.mock.calls),
      h.alerte.mock.calls,
      h.etat.suivis.map((s) => [s["resultat"], s["dernierCode"]]),
    ]);
    for (const interdit of [
      "Société",
      "Claude",
      "exemple.invalid",
      SECRET,
      APPORTEUR,
      id(1),
      "SENTINELLE",
    ])
      expect(tout).not.toContain(interdit);
  });
});

describe("l'e-mail de prise de contact doit être parti", () => {
  it.each([
    ["en attente", [courriel(1, { status: "pending", sentAt: null })]],
    ["sans ligne", []],
    ["échoué", [courriel(1, { status: "failed", sentAt: null })]],
    ["rebondi", [courriel(1, { bounceType: "hard" })]],
    ["envoyé il y a 10 min", [courriel(1, { sentAt: new Date(T0.getTime() - HEURE / 6) })]],
    ["d'un autre gabarit", [courriel(1, { template: "autre" })]],
    ["d'un autre type d'entité", [courriel(1, { entityType: "Autre" })]],
  ])("%s : aucun envoi", async (_nom, lignes) => {
    h.etat.rebonds = lignes;
    await passage();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.etat.suivis).toEqual([]);
  });

  it("comptées « en attente » tant qu'elle n'est pas partie, pas après un rebond", async () => {
    h.etat.rebonds = [];
    expect((await passage()).enAttente).toBe(1);
    h.etat.rebonds = [courriel(1, { bounceType: "hard" })];
    expect((await passage()).enAttente).toBe(0);
    h.etat.rebonds = [courriel(1)];
    expect(await passage()).toMatchObject({ enAttente: 0, acquittes: 1 });
  });

  it.each([
    ["sans rebond", null],
    ["rebond temporaire", "soft"],
  ])("envoyé il y a 2 h, %s : envoi", async (_nom, bounceType) => {
    h.etat.rebonds = [courriel(1, { sentAt: new Date(T0.getTime() - 2 * HEURE), bounceType })];
    expect((await passage()).acquittes).toBe(1);
  });

  it("le délai est une constante d'une heure", () => {
    expect(DELAI_APRES_PRISE_DE_CONTACT_MS).toBe(HEURE);
  });
});

describe("relecture juste avant chaque envoi", () => {
  /** Pendant le premier appel, `changer` modifie la base. */
  async function pendantLePremierEnvoi(changer: () => void) {
    h.etat.presentations = [presentation(1), presentation(2)];
    fetchMock.mockImplementationOnce(async () => {
      changer();
      return cree();
    });
    return passage();
  }

  it.each([
    ["démentie", () => (h.etat.presentations[1]!["statut"] = "dementie")],
    ["opposée", () => h.etat.oppositions.push({ emailHash: hashEmailForLookup(adresse(2)) })],
    [
      "apporteur écarté",
      () => h.etat.oppositions.push({ emailHash: "SENTINELLE_EMPREINTE", effacementDemandeLe: T0 }),
    ],
    ["nom changé", () => (h.etat.presentations[1]!["personneNom"] = "Autre Personne")],
    ["e-mail changé", () => (h.etat.presentations[1]!["personneEmail"] = adresse(77))],
    ["téléphone changé", () => (h.etat.presentations[1]!["personneTelephone"] = "+33200000000")],
  ])("la deuxième devient %s : un seul appel, rien d'écrit pour elle", async (_nom, changer) => {
    const bilan = await pendantLePremierEnvoi(changer);
    expect(bilan).toMatchObject({ envoyes: 1, arret: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(suivi(2)).toBeUndefined();
  });

  it("la fiche modifiée part au passage suivant", async () => {
    await pendantLePremierEnvoi(() => (h.etat.presentations[1]!["personneNom"] = "Autre Personne"));
    expect((await passage(HEURE)).envoyes).toBe(1);
    expect(appel(1).corps).toContain("Autre Personne");
  });

  it("relecture en échec : arrêt du passage", async () => {
    const bilan = await pendantLePremierEnvoi(
      () => (h.etat.panne = { table: "coordonnees", erreur: new Error("base") }),
    );
    expect(bilan.arret).toBe("erreur_interne");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(suivi(2)).toBeUndefined();
  });
});

describe("deux passages en même temps", () => {
  it.each([
    ["sans suivi", []],
    [
      "avec un essai déjà en échec",
      [{ presentationId: id(1), emisLe: CONTACT, dernierEssaiLe: CONTACT, essais: 1 }],
    ],
  ])("%s : un seul corps, un seul emis_le", async (_nom, suivis) => {
    h.etat.suivis = suivis.map((x) => ({ ...x }));
    vi.setSystemTime(T0);
    await Promise.all([
      balayerDeclarationsReseau(T0),
      balayerDeclarationsReseau(new Date(T0.getTime() + 1)),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(h.etat.suivis).toHaveLength(1);
    expect(JSON.parse(appel(0).corps).emis_le).toBe((suivi(1)["emisLe"] as Date).toISOString());
  });
});

describe("dossiers d'essai", () => {
  it.each([
    ["SIREN de la Société", { siren: "108018631" }],
    ["note interne d'essai", { noteInterne: "ESSAI recette du jour" }],
    ["nom ESSAI et adresse +essai", { nom: "ESSAI", email: "a+essai@exemple.invalid" }],
  ])("%s : aucun envoi", async (_nom, x) => {
    h.etat.apporteurs = [apporteur(x)];
    await passage();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("apporteur illisible : aucun envoi", async () => {
    vi.stubEnv("PII_ENCRYPTION_KEY", "a".repeat(64));
    h.etat.apporteurs = [apporteur({ nom: "enc:v1:abîmé" })];
    await passage();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

/** Une ligne d'un AUTRE envoi (ou consignée sans entité) à la même adresse. */
function autreEnvoi(n: number, x: Record<string, unknown> = {}) {
  return {
    recipient: adresse(n),
    template: "autre-gabarit",
    entityType: null,
    entityId: null,
    status: "bounced",
    sentAt: null,
    bounceType: "hard",
    bouncedAt: CONTACT,
    ...x,
  };
}

describe("adresse en rebond dur, quel que soit l'envoi", () => {
  it.each([
    ["sur un autre gabarit", {}],
    ["consigné sans entité", { template: "rebond-consigne" }],
  ])("rebond %s : aucun envoi, rien d'écrit, pas « en attente »", async (_nom, x) => {
    h.etat.rebonds = [courriel(1), autreEnvoi(1, x)];
    expect(await passage()).toMatchObject({ envoyes: 0, enAttente: 0, arret: null });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.etat.suivis).toEqual([]);
  });

  it("prise de contact jamais partie vers une adresse morte : pas « en attente »", async () => {
    h.etat.rebonds = [courriel(1, { status: "pending", sentAt: null }), autreEnvoi(1)];
    expect(await passage()).toMatchObject({ envoyes: 0, enAttente: 0 });
    expect(h.etat.suivis).toEqual([]);
  });

  it("rebond arrivé pendant le premier envoi : la deuxième ne part pas", async () => {
    h.etat.presentations = [presentation(1), presentation(2)];
    fetchMock.mockImplementationOnce(async () => {
      h.etat.rebonds.push(autreEnvoi(2));
      return cree();
    });
    expect(await passage()).toMatchObject({ envoyes: 1, arret: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(suivi(2)).toBeUndefined();
  });

  it.each([
    ["partie", [courriel(1)]],
    ["jamais partie", []],
  ])(
    "lecture du rebond en échec (prise de contact %s) : motif propre, aucun envoi",
    async (_n, l) => {
      h.etat.rebonds = l;
      h.etat.panneRebond = true;
      expect((await passage()).arret).toBe("rebonds_illisibles");
      expect(fetchMock).not.toHaveBeenCalled();
      expect(h.etat.suivis).toEqual([]);
      expect(alertes()).toEqual([
        { kind: "reseau_canal", nature: "declarations_rebonds", detail: "rebonds_illisibles" },
      ]);
    },
  );

  it("vingt adresses mortes rangées devant n'empêchent pas la suivante de partir", async () => {
    const mortes = Array.from({ length: PLAFOND_DECLARATIONS }, (_, i) => i + 1);
    const saine = PLAFOND_DECLARATIONS + 1;
    h.etat.presentations = [...mortes, saine].map((n) => presentation(n));
    // Rebond relevé sur un AUTRE envoi : seul le contrôle par adresse l'écarte.
    h.etat.rebonds = [
      ...[...mortes, saine].map((n) => courriel(n)),
      ...mortes.map((n) => autreEnvoi(n)),
    ];
    expect(await passage()).toMatchObject({ envoyes: 1, acquittes: 1 });
    expect(appel(0).corps).toContain(id(saine));
  });

  it("comptage « en attente » : une lecture des rebonds par page, pas une par ligne", async () => {
    h.etat.presentations = Array.from({ length: 30 }, (_, i) => presentation(i + 1));
    h.etat.rebonds = [autreEnvoi(2), autreEnvoi(3)];
    h.prisma.emailLog.findFirst.mockClear();
    h.prisma.emailLog.findMany.mockClear();
    const bilan = await passage();
    expect(bilan.enAttente).toBe(28);
    expect(h.prisma.emailLog.findFirst).not.toHaveBeenCalled();
    // Rebond de prise de contact, prise de contact partie, rebonds par adresse.
    expect(h.prisma.emailLog.findMany).toHaveBeenCalledTimes(3);
  });

  it.each(["soft", "hard_leve"])("rebond « %s » : la déclaration part", async (bounceType) => {
    h.etat.rebonds = [courriel(1), autreEnvoi(1, { bounceType })];
    expect((await passage()).acquittes).toBe(1);
  });
});

describe("présentation effacée", () => {
  const effacer = () => (h.etat.presentations[0]!["personneNom"] = MARQUE_EFFACEMENT);

  it("deux jours de suite : aucun envoi, aucune alerte, suivi marqué", async () => {
    effacer();
    expect(await passage()).toMatchObject({ envoyes: 0, anomalies: 0 });
    expect(await passage(24 * HEURE)).toMatchObject({ envoyes: 0, anomalies: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(alertes()).toEqual([]);
    expect(suivi(1)).toMatchObject({ resultat: "anomalie", dernierCode: "anomalie_effacee" });
  });

  it("déjà tentée sans réponse puis effacée : `emis_le` et les essais sont gardés", async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new Error("x"), { name: "TimeoutError" }));
    await passage();
    h.alerte.mockClear();
    effacer();
    expect(await passage(24 * HEURE)).toMatchObject({ envoyes: 0, anomalies: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(alertes()).toEqual([]);
    expect(suivi(1)).toMatchObject({ dernierCode: "anomalie_effacee", emisLe: T0, essais: 1 });
  });

  it("effacée et jamais partie : pas « en attente »", async () => {
    h.etat.presentations[0]!["personneEmail"] = MARQUE_EFFACEMENT;
    h.etat.rebonds = [];
    expect(await passage()).toMatchObject({ envoyes: 0, enAttente: 0 });
    expect(h.etat.suivis).toEqual([]);
  });

  it("une autre anomalie (« invalide ») alerte toujours", async () => {
    h.etat.presentations[0]!["personneEmail"] = "pas une adresse";
    expect((await passage()).anomalies).toBe(1);
    expect(alertes().map((a) => a.nature)).toContain("declaration_anomalie");
  });
});

describe("photo de l'apporteur « ignorée » par le CRM", () => {
  const ignoree = (acquitteLe: Date | null) => {
    h.etat.photos = [
      {
        apporteurId: APPORTEUR,
        emisLe: CONTACT,
        acquitteLe,
        refuseLe: CONTACT,
        dernierCode: "200_ignore",
      },
    ];
  };

  it("déjà acquittée : le CRM connaît la fiche, la déclaration part", async () => {
    ignoree(CONTACT);
    expect((await passage()).acquittes).toBe(1);
  });

  it("jamais acquittée : rien ne part", async () => {
    ignoree(null);
    expect((await passage()).envoyes).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("acquittée puis refusée (422) : rien ne part", async () => {
    ignoree(CONTACT);
    h.etat.photos[0]!["dernierCode"] = "422";
    expect((await passage()).envoyes).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
