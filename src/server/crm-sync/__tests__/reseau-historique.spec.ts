// Historique d'attribution vers le CRM (éteint par défaut). Aucune donnée réelle.
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  type Ligne = Record<string, unknown>;
  const etat = {
    presentations: [] as Ligne[],
    reservations: [] as Ligne[],
    etablissements: [] as Ligne[],
    forcees: [] as Ligne[],
    dementis: [] as Ligne[],
    attentes: [] as Ligne[],
    photos: [] as Ligne[],
    outbox: [] as Ligne[],
    ecartes: new Set<string>(),
    essais: new Set<string>(),
    illisibles: new Set<string>(),
    panneEssai: false,
    lectures: 0,
    panne: null as unknown,
  };
  function vrai(valeur: unknown, filtre: unknown): boolean {
    if (filtre === null || typeof filtre !== "object") return valeur === filtre;
    const f = filtre as Record<string, unknown>;
    // Comme en SQL : « différent de x » écarte les valeurs nulles.
    if ("not" in f)
      return f["not"] === null ? valeur != null : valeur != null && valeur !== f["not"];
    if ("in" in f) return (f["in"] as unknown[]).includes(valeur);
    if ("gte" in f) return valeur != null && (valeur as Date) >= (f["gte"] as Date);
    if ("lt" in f) return valeur != null && (valeur as Date) < (f["lt"] as Date);
    if ("gt" in f) return valeur != null && (valeur as string) > (f["gt"] as string);
    return correspond((valeur ?? {}) as Ligne, f);
  }
  function correspond(l: Ligne, where: Ligne): boolean {
    return Object.entries(where).every(([k, f]) =>
      k === "OR"
        ? (f as Ligne[]).some((w) => correspond(l, w))
        : k === "NOT"
          ? !correspond(l, f as Ligne)
          : vrai(l[k] ?? null, f),
    );
  }
  const table = (
    nom:
      | "presentations"
      | "reservations"
      | "etablissements"
      | "forcees"
      | "dementis"
      | "attentes"
      | "photos",
  ) => ({
    findMany: vi.fn(async (a: { where?: Ligne }) => {
      etat.lectures += 1;
      if (etat.panne) throw etat.panne;
      return etat[nom].filter((l) => correspond(l, a.where ?? {}));
    }),
  });
  return {
    etat,
    prisma: {
      presentationEntreprise: table("presentations"),
      presentationReservation: table("reservations"),
      presentationEtablissement: table("etablissements"),
      apporteurAffectationForcee: table("forcees"),
      declarationEnAttente: table("attentes"),
      apporteurReseau: {
        // Contresigné avant toute émission : la fiche est « connue active » (ADR 0051 § m).
        findMany: vi.fn(async (a: { where: { id: { in: string[] } } }) =>
          a.where.id.in.map((id) => ({
            id,
            signeParSocieteAt: new Date("2026-01-01T00:00:00.000Z"),
          })),
        ),
      },
      crmReseauSynchro: table("photos"),
      crmReseauDementi: table("dementis"),
      propositionRendezVousPresentation: { findMany: vi.fn(async () => []) },
      crmSyncOutbox: {
        deleteMany: vi.fn(async (a: { where: Ligne }) => {
          const avant = etat.outbox.length;
          etat.outbox = etat.outbox.filter((l) => !correspond(l, a.where));
          return { count: avant - etat.outbox.length };
        }),
        count: vi.fn(async (a: { where: Ligne }) => {
          etat.lectures += 1;
          return etat.outbox.filter((l) => correspond(l, a.where)).length;
        }),
        findMany: vi.fn(async (a: { where: Ligne }) =>
          etat.outbox.filter((l) => correspond(l, a.where)),
        ),
        findUnique: vi.fn(
          async (a: { where: { id: string } }) =>
            etat.outbox.find((l) => l["id"] === a.where.id) ?? null,
        ),
        create: vi.fn(async ({ data }: { data: Ligne }) => {
          if (etat.outbox.some((l) => l["eventId"] === data["eventId"]))
            throw Object.assign(new Error("x"), { code: "P2002" });
          const ligne = { id: `o${etat.outbox.length}`, status: "pending", attempts: 0, ...data };
          etat.outbox.push(ligne);
          return ligne;
        }),
        update: vi.fn(async (a: { where: { id: string }; data: Ligne }) => {
          Object.assign(
            etat.outbox.find((l) => l["id"] === a.where.id)!,
            a.data,
          );
        }),
      },
    },
    alerte: vi.fn(async () => undefined),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("../alerts", () => ({ alertCrmSync: h.alerte }));
vi.mock("@/features/apporteurs-reseau/dossiers-essai-lecture", () => ({
  idsApporteursHorsEssai: vi.fn(async (ids: string[], illisibles?: Set<string>) => {
    if (h.etat.panneEssai) throw new Error("x");
    for (const id of ids) if (h.etat.illisibles.has(id)) illisibles?.add(id);
    return new Set(ids.filter((id) => !h.etat.essais.has(id) && !h.etat.illisibles.has(id)));
  }),
}));
vi.mock("@/features/apporteurs-reseau/occupation", () => ({
  priseEnChargeSocieteOccupe: vi.fn(async () => false),
}));
vi.mock("../reseau-apporteur", () => ({
  OppositionsIllisibles: class extends Error {},
  lireEcartes: vi.fn(async () => h.etat.ecartes),
  lireBorne: vi.fn(),
}));

import { purgerOutboxCrm } from "@/server/newsletter/retention";
import { MOTIF_HISTORIQUE_DOSSIER_ILLISIBLE } from "../config";
import { emitOutboxRow } from "../emit";
import { eventIdDeterministe } from "../event-id";
import {
  balayerHistoriqueReseau,
  etatsDe,
  eventIdHistorique,
  type Etape,
  type PresentationHistorique,
} from "../reseau-historique";

const d = (s: string) => new Date(s);
const RECUE = d("2027-01-10T10:00:00+01:00");
const TERME = d("2027-03-10T23:59:59.999+01:00");
const MAINTENANT = d("2027-05-01T08:00:00+02:00");

const base: PresentationHistorique = {
  siren: "100000000",
  statut: "reservee",
  recueAt: RECUE,
  confirmeeAt: null,
  contactEnvoyeAt: RECUE,
  protegeeJusquAt: null,
  reservation: { reserveeJusquAt: TERME, echueAt: null, valideeAt: null, retenue: false },
  etablissement: { siret: "10000000000017", entreprise: false, etendueAt: null },
  forcee: false,
  resilieAt: null,
};
const etapes = (p: Partial<PresentationHistorique>) =>
  etatsDe({ ...base, ...p }).map((e) => e.etape);

describe("etatsDe", () => {
  it("déclarée et réservée, datées avec l'heure", () => {
    expect(etatsDe(base)).toEqual([
      { etape: "declaree", etat: "declaree", le: RECUE, siret: "10000000000017" },
      { etape: "reservee", etat: "reservee", le: RECUE, siret: "10000000000017" },
    ]);
  });

  it("fiche accusée AVANT la contresignature : le CRM la croit « en attente », rien", async () => {
    presentation();
    h.etat.photos[0]!["emisLe"] = new Date("2025-12-31T00:00:00.000Z");
    await balayerHistoriqueReseau(MAINTENANT);
    expect(h.etat.outbox).toEqual([]);
  });

  it.each(["reservee", "terminee"])(
    "%s sans contact, confirmation, validation ni forçage : rien",
    (statut) => {
      expect(etapes({ statut, contactEnvoyeAt: null })).toEqual([]);
    },
  );

  it.each([
    ["contactée", { contactEnvoyeAt: RECUE }],
    ["confirmée", { confirmeeAt: RECUE }],
    ["validée", { reservation: { ...base.reservation!, valideeAt: RECUE } }],
  ])("%s : le début part, daté de la réception", (_n, fait) => {
    const etats = etatsDe({ ...base, contactEnvoyeAt: null, ...fait });
    expect(etats.slice(0, 2).map((e) => [e.etape, e.le])).toEqual([
      ["declaree", RECUE],
      ["reservee", RECUE],
    ]);
  });

  it("déjà connue et hors champ : rien ; démentie : aucune étape déduite de la ligne", () => {
    expect(etapes({ statut: "deja_connue" })).toEqual([]);
    expect(etapes({ statut: "hors_champ" })).toEqual([]);
    expect(etapes({ statut: "dementie", confirmeeAt: MAINTENANT })).toEqual([]);
  });

  it("validée : confirmeeAt, ou valideeAt en cas de rattrapage", () => {
    const confirmee = d("2027-03-18T14:00:00+01:00");
    const validee = d("2027-03-20T09:00:00+01:00");
    const r = { ...base.reservation!, valideeAt: validee };
    const lue = (reservation: PresentationHistorique["reservation"]) =>
      etatsDe({ ...base, statut: "confirmee", confirmeeAt: confirmee, reservation })[2]!.le;
    expect(lue(r)).toBe(confirmee);
    expect(lue({ ...r, echueAt: d("2027-03-11T06:00:00+01:00") })).toBe(validee);
  });

  it("échue de réservation : le terme, ou echueAt si retenue ; jamais après validation", () => {
    const echueAt = d("2027-03-25T06:00:00+01:00");
    const r = { ...base.reservation!, echueAt };
    const fin = etatsDe({ ...base, statut: "terminee", reservation: r }).at(-1)!;
    expect(fin).toMatchObject({ etape: "echue-reservation", etat: "echue", le: TERME });
    expect(
      etatsDe({ ...base, statut: "terminee", reservation: { ...r, retenue: true } }).at(-1)!.le,
    ).toBe(echueAt);
    expect(etapes({ statut: "terminee", reservation: { ...r, valideeAt: echueAt } })).toEqual([
      "declaree",
      "reservee",
    ]);
  });

  it("échue de protection : protegeeJusquAt, sinon le terme de la réservation", () => {
    const protegee = d("2027-04-18T14:00:00+02:00");
    const p = { statut: "terminee", confirmeeAt: d("2027-02-01T10:00:00+01:00") };
    expect(etatsDe({ ...base, ...p, protegeeJusquAt: protegee }).at(-1)).toMatchObject({
      etape: "echue-protection",
      le: protegee,
    });
    expect(etatsDe({ ...base, ...p }).at(-1)!.le).toBe(TERME);
  });

  it.each([
    ["après le terme, retenue", true, null, "2027-04-05", "2027-04-05"],
    ["avant le terme, retenue", true, null, "2027-03-01", "terme"],
    ["après le terme, non retenue", false, null, "2027-04-05", "terme"],
    ["après le terme, échéance constatée", true, "2027-03-25", "2027-04-05", "2027-03-25"],
  ])("fin de réservation, résiliation %s", (_n, retenue, echue, resilie, attendu) => {
    const jour = (j: string) => d(`${j}T06:00:00Z`);
    const fin = etatsDe({
      ...base,
      statut: "terminee",
      reservation: { ...base.reservation!, retenue, echueAt: echue ? jour(echue) : null },
      resilieAt: jour(resilie),
    }).at(-1)!;
    expect(fin.etape).toBe("echue-reservation");
    expect(fin.le).toEqual(attendu === "terme" ? TERME : jour(attendu));
  });

  it("fin de protection : jamais avant la validation", () => {
    const confirmee = d("2027-02-01T10:00:00+01:00");
    const fin = etatsDe({
      ...base,
      statut: "terminee",
      confirmeeAt: confirmee,
      protegeeJusquAt: d("2027-01-20T10:00:00+01:00"),
    }).at(-1)!;
    expect(fin).toMatchObject({ etape: "echue-protection", le: confirmee });
  });

  describe("une fin n'est jamais datée avant un état déjà atteint", () => {
    const APRES = d("2027-04-10T10:00:00+02:00");
    const etendu = (etendueAt: Date) => ({
      siret: "10000000000017",
      entreprise: true,
      etendueAt,
    });
    const confirmee = d("2027-02-01T10:00:00+01:00");

    it.each([
      ["echue-reservation", {}],
      ["echue-protection", { confirmeeAt: confirmee }],
    ])("%s : extension après le terme, fin à l'instant de l'extension, sans SIRET", (etape, p) => {
      const fin = etatsDe({
        ...base,
        ...p,
        statut: "terminee",
        etablissement: etendu(APRES),
      }).at(-1)!;
      expect(fin).toEqual({ etape, etat: "echue", le: APRES });
    });

    it("affectation forcée après la fin : fin à sa date", () => {
      const etats = etatsDe({
        ...base,
        forcee: true,
        statut: "terminee",
        recueAt: APRES,
        confirmeeAt: APRES,
        protegeeJusquAt: TERME,
      });
      expect(etats.map((e) => [e.etape, e.le])).toEqual([
        ["forcee", APRES],
        ["echue-protection", APRES],
      ]);
    });

    it("extension avant le terme : date de fin inchangée", () => {
      const fin = etatsDe({
        ...base,
        statut: "terminee",
        etablissement: etendu(d("2027-02-15T10:00:00+01:00")),
      }).at(-1)!;
      expect(fin).toEqual({ etape: "echue-reservation", etat: "echue", le: TERME });
    });
  });

  it("extension : sans SIRET ; le SIRET reste sur ce qui la précède", () => {
    const etendueAt = d("2027-02-15T10:00:00+01:00");
    const etats = etatsDe({
      ...base,
      statut: "confirmee",
      confirmeeAt: d("2027-03-01T10:00:00+01:00"),
      etablissement: { siret: "10000000000017", entreprise: true, etendueAt },
    });
    expect(etats.map((e) => [e.etape, e.siret])).toEqual([
      ["declaree", "10000000000017"],
      ["reservee", "10000000000017"],
      ["validee", undefined],
      ["etendue", undefined],
    ]);
  });

  it("affectation forcée : un seul événement", () => {
    expect(etapes({ forcee: true, statut: "confirmee", confirmeeAt: RECUE })).toEqual(["forcee"]);
  });

  it("identifiant stable et déterministe, distinct par étape", () => {
    expect(eventIdHistorique("p1", "declaree")).toBe(
      eventIdDeterministe("reseau-historique:p1:declaree"),
    );
    expect(eventIdHistorique("p1", "echue-reservation")).not.toBe(
      eventIdHistorique("p1", "echue-protection"),
    );
  });
});

const ID = "00000000-0000-4000-8000-000000000001";
const APPORTEUR = "00000000-0000-4000-8000-0000000000a1";

function reservation(extra: Record<string, unknown> = {}) {
  return {
    presentationId: ID,
    reserveeJusquAt: TERME,
    echueAt: null,
    valideeAt: null,
    rendezVousPrisAt: null,
    ...extra,
  };
}

/** Contenu métier de l'étape en file, s'il y en a une. */
function envoiDe(etape: Etape) {
  const ligne = h.etat.outbox.find((o) => o["eventId"] === eventIdHistorique(ID, etape));
  return (ligne?.["payload"] as { payload: Record<string, unknown> } | undefined)?.payload;
}

function presentation(extra: Record<string, unknown> = {}, apporteur = {}) {
  const ligne = {
    id: ID,
    apporteurId: APPORTEUR,
    siren: "100000000",
    statut: "reservee",
    recueAt: RECUE,
    confirmeeAt: null,
    protegeeJusquAt: null,
    contactEnvoyeAt: RECUE,
    apporteur: {
      siren: "999999999",
      statut: "signe",
      signeParApporteurAt: RECUE,
      signeParSocieteAt: RECUE,
      contratSigneCle: "cle",
      ...apporteur,
    },
    ...extra,
  };
  h.etat.presentations.push(ligne);
  return ligne as Record<string, unknown> & { apporteur: { statut: string } };
}

beforeEach(() => {
  Object.assign(h.etat, {
    presentations: [],
    reservations: [],
    etablissements: [],
    forcees: [],
    dementis: [],
    attentes: [],
    photos: [{ apporteurId: APPORTEUR, emisLe: RECUE, acquitteLe: RECUE, refuseLe: null }],
    outbox: [],
    ecartes: new Set(),
    essais: new Set(),
    illisibles: new Set(),
    panneEssai: false,
    lectures: 0,
    panne: null,
  });
  h.alerte.mockClear();
  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_DECLARATIONS_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_HISTORIQUE_ENABLED", "true");
  vi.stubEnv("CRM_RESEAU_HISTORIQUE_DEPUIS", "2027-01-01T00:00:00Z");
  vi.stubEnv("CRM_SYNC_URL", "https://crm.example.test/api/internal/site-sync");
  vi.stubEnv("SITE_SYNC_HMAC_SECRET", "s".repeat(64));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("balayerHistoriqueReseau", () => {
  it.each([
    "CRM_SYNC_ENABLED",
    "CRM_SYNC_RESEAU_ENABLED",
    "CRM_SYNC_RESEAU_DECLARATIONS_ENABLED",
    "CRM_SYNC_RESEAU_HISTORIQUE_ENABLED",
  ])("%s éteint : aucune lecture", async (cle) => {
    presentation();
    vi.stubEnv(cle, "false");
    await balayerHistoriqueReseau(MAINTENANT);
    expect(h.etat.lectures).toBe(0);
    expect(h.etat.outbox).toEqual([]);
  });

  it.each(["", "2027-01-01", "demain"])("date « %s » : rien", async (date) => {
    presentation();
    vi.stubEnv("CRM_RESEAU_HISTORIQUE_DEPUIS", date);
    expect((await balayerHistoriqueReseau(MAINTENANT)).arret).toBe("date");
    expect(h.etat.lectures).toBe(0);
  });

  it("enveloppe à clés exactes ; deux passages = les mêmes lignes", async () => {
    presentation();
    await balayerHistoriqueReseau(MAINTENANT);
    await balayerHistoriqueReseau(MAINTENANT);
    expect(h.etat.outbox).toHaveLength(2);
    const eventId = eventIdHistorique(ID, "declaree");
    expect(h.etat.outbox[0]!["payload"]).toEqual({
      schema_version: 4,
      event_id: eventId,
      event_type: "reseau_attribution_historique",
      occurred_at: "2027-01-10T09:00:00.000Z",
      subject_ref: `site:presentation:${ID}`,
      payload: {
        siren: "100000000",
        etat: "declaree",
        le: "2027-01-10T09:00:00.000Z",
        apporteur_ref: `site:apporteur:${APPORTEUR}`,
      },
    });
  });

  it("une date changée après la mise en file ne réécrit pas l'événement", async () => {
    const ligne = presentation({
      statut: "terminee",
      confirmeeAt: d("2027-02-01T10:00:00+01:00"),
      protegeeJusquAt: d("2027-04-01T10:00:00+02:00"),
    });
    await balayerHistoriqueReseau(MAINTENANT);
    const avant = JSON.stringify(h.etat.outbox);
    ligne.protegeeJusquAt = d("2027-04-20T10:00:00+02:00");
    h.etat.etablissements.push({
      presentationId: ID,
      siret: "10000000000017",
      entreprise: false,
      etendueAt: null,
    });
    await balayerHistoriqueReseau(MAINTENANT);
    expect(JSON.stringify(h.etat.outbox)).toBe(avant);
  });

  it("rien avant la date de départ, sans photo, ou pour un apporteur écarté", async () => {
    presentation({ recueAt: d("2026-12-31T10:00:00Z") });
    await balayerHistoriqueReseau(MAINTENANT);
    h.etat.presentations = [];
    presentation();
    h.etat.ecartes.add(APPORTEUR);
    await balayerHistoriqueReseau(MAINTENANT);
    h.etat.ecartes.clear();
    h.etat.photos = [];
    await balayerHistoriqueReseau(MAINTENANT);
    expect(h.etat.outbox).toEqual([]);
  });

  it.each(["reservee", "terminee"])(
    "%s jamais contactée : rien, occupée ou non",
    async (statut) => {
      presentation({ statut, contactEnvoyeAt: null });
      h.etat.reservations.push(reservation({ echueAt: d("2027-03-11T06:00:00+01:00") }));
      await balayerHistoriqueReseau(MAINTENANT);
      expect(h.etat.outbox).toEqual([]);
    },
  );

  it("fin retenue par un rendez-vous : datée de l'échéance constatée", async () => {
    const echueAt = d("2027-03-25T06:00:00+01:00");
    presentation({ statut: "terminee" });
    h.etat.reservations.push(reservation({ echueAt, rendezVousPrisAt: d("2027-03-01T10:00:00Z") }));
    await balayerHistoriqueReseau(MAINTENANT);
    expect(envoiDe("echue-reservation")?.le).toBe(echueAt.toISOString());
  });

  describe("contact tout juste posé : l'envoi du message peut encore échouer", () => {
    const avant = (minutes: number) => new Date(MAINTENANT.getTime() - minutes * 60_000);

    it("moins d'une heure et rien d'autre : rien en file", async () => {
      presentation({ contactEnvoyeAt: avant(59) });
      await balayerHistoriqueReseau(MAINTENANT);
      expect(h.etat.outbox).toEqual([]);
    });

    it("plus d'une heure : déclarée et réservée", async () => {
      presentation({ contactEnvoyeAt: avant(61) });
      await balayerHistoriqueReseau(MAINTENANT);
      expect(envoiDe("declaree")).toBeDefined();
      expect(envoiDe("reservee")).toBeDefined();
    });

    it("terminée non confirmée : rien, puis début et fin ensemble, sans constat", async () => {
      presentation({ statut: "terminee", contactEnvoyeAt: avant(59) });
      h.etat.reservations.push(reservation());
      await balayerHistoriqueReseau(MAINTENANT);
      expect(h.etat.outbox).toEqual([]);
      await balayerHistoriqueReseau(new Date(MAINTENANT.getTime() + 60 * 60_000));
      expect(h.etat.outbox.map((o) => o["eventId"])).toEqual(
        (["declaree", "reservee", "echue-reservation"] as const).map((e) =>
          eventIdHistorique(ID, e),
        ),
      );
    });

    it("confirmée avec contact récent : les états partent", async () => {
      presentation({ statut: "confirmee", confirmeeAt: avant(5), contactEnvoyeAt: avant(10) });
      await balayerHistoriqueReseau(MAINTENANT);
      expect(envoiDe("declaree")).toBeDefined();
      expect(envoiDe("validee")).toBeDefined();
    });
  });

  it("résiliation après le terme d'une réservation retenue : rien avant sa date", async () => {
    const resilieAt = d("2027-06-05T10:00:00+02:00");
    const ligne = presentation();
    h.etat.reservations.push(reservation({ rendezVousPrisAt: d("2027-03-01T10:00:00Z") }));
    await balayerHistoriqueReseau(MAINTENANT);
    for (const o of h.etat.outbox) o["status"] = "sent";
    ligne.statut = "terminee";
    Object.assign(ligne.apporteur, { statut: "resilie", resilieAt });
    expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(0);
    await balayerHistoriqueReseau(d("2027-06-06T10:00:00+02:00"));
    expect(envoiDe("echue-reservation")?.le).toBe(resilieAt.toISOString());
  });

  it("résilié : la fin seulement, et si le début est parti", async () => {
    const ligne = presentation();
    await balayerHistoriqueReseau(MAINTENANT);
    ligne.statut = "terminee";
    ligne.apporteur.statut = "resilie";
    h.etat.reservations.push({
      presentationId: ID,
      reserveeJusquAt: TERME,
      echueAt: null,
      valideeAt: null,
      rendezVousPrisAt: null,
    });
    await balayerHistoriqueReseau(MAINTENANT);
    expect(h.etat.outbox).toHaveLength(2);
    for (const o of h.etat.outbox) o["status"] = "sent";
    await balayerHistoriqueReseau(MAINTENANT);
    expect(h.etat.outbox).toHaveLength(3);
    expect(h.etat.outbox[2]!["eventId"]).toBe(eventIdHistorique(ID, "echue-reservation"));
  });

  describe("purge de la file", () => {
    const envoyees = () => {
      for (const o of h.etat.outbox)
        Object.assign(o, { status: "sent", sentAt: d("2027-02-01T10:00:00Z") });
    };

    it("début envoyé il y a plus de 30 jours, apporteur résilié : la fin part", async () => {
      const ligne = presentation();
      await balayerHistoriqueReseau(MAINTENANT);
      envoyees();
      await purgerOutboxCrm(MAINTENANT, 30);
      ligne.statut = "terminee";
      ligne.apporteur.statut = "resilie";
      h.etat.reservations.push({
        presentationId: ID,
        reserveeJusquAt: TERME,
        echueAt: null,
        valideeAt: null,
        rendezVousPrisAt: null,
      });
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(1);
      expect(h.etat.outbox.at(-1)!["eventId"]).toBe(eventIdHistorique(ID, "echue-reservation"));
    });

    it("une étape déjà envoyée n'est pas remise en file", async () => {
      presentation();
      await balayerHistoriqueReseau(MAINTENANT);
      envoyees();
      await purgerOutboxCrm(MAINTENANT, 30);
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(0);
    });
  });

  describe("présentation démentie", () => {
    const CONFIRME = d("2027-02-05T15:00:00+01:00");
    const FIN = eventIdDeterministe(
      `reseau-historique:${"00000000-0000-4000-8000-000000000001"}:echue-dementi`,
    );
    const fin = () => h.etat.outbox.find((o) => o["eventId"] === FIN);
    const contenu = () => (fin()!["payload"] as { payload: Record<string, unknown> }).payload;
    const dementi = (confirmeLe: Date | null) =>
      h.etat.dementis.push({ presentationId: ID, confirmeLe });

    async function commencee() {
      const ligne = presentation();
      await balayerHistoriqueReseau(MAINTENANT);
      ligne.statut = "dementie";
      return ligne;
    }

    it("sans début en file : rien du tout", async () => {
      presentation({ statut: "dementie" });
      dementi(CONFIRME);
      await balayerHistoriqueReseau(MAINTENANT);
      expect(h.etat.outbox).toEqual([]);
    });

    it("début en file : une seule fin « echue », datée du démenti confirmé", async () => {
      await commencee();
      dementi(CONFIRME);
      await balayerHistoriqueReseau(MAINTENANT);
      await balayerHistoriqueReseau(MAINTENANT);
      expect(h.etat.outbox).toHaveLength(3);
      expect(contenu()).toMatchObject({ etat: "echue", le: CONFIRME.toISOString() });
    });

    it.each([
      ["sans ligne de démenti", undefined],
      ["non confirmé", null],
      ["confirmé à venir", d("2027-06-01T10:00:00Z")],
    ])("%s : datée du passage, puis figée", async (_n, confirmeLe) => {
      await commencee();
      if (confirmeLe !== undefined) dementi(confirmeLe);
      await balayerHistoriqueReseau(MAINTENANT);
      expect(contenu()["le"]).toBe(MAINTENANT.toISOString());
      await balayerHistoriqueReseau(d("2027-05-02T08:00:00Z"));
      expect(contenu()["le"]).toBe(MAINTENANT.toISOString());
    });

    it("jamais avant la réception", async () => {
      await commencee();
      dementi(d("2027-01-01T10:00:00Z"));
      await balayerHistoriqueReseau(MAINTENANT);
      expect(contenu()["le"]).toBe(RECUE.toISOString());
    });

    it("aucune étape intermédiaire, et rien si une fin est déjà en file", async () => {
      const ligne = presentation({
        statut: "terminee",
        confirmeeAt: d("2027-02-01T10:00:00+01:00"),
        protegeeJusquAt: d("2027-04-01T10:00:00+02:00"),
      });
      await balayerHistoriqueReseau(MAINTENANT);
      const avant = h.etat.outbox.length;
      ligne.statut = "dementie";
      h.etat.etablissements.push({
        presentationId: ID,
        siret: "10000000000017",
        entreprise: true,
        etendueAt: d("2027-02-15T10:00:00Z"),
      });
      await balayerHistoriqueReseau(MAINTENANT);
      expect(h.etat.outbox).toHaveLength(avant);
    });

    it("résilié : la fin part si le début est envoyé, pas s'il attend", async () => {
      const ligne = await commencee();
      ligne.apporteur.statut = "resilie";
      await balayerHistoriqueReseau(MAINTENANT);
      expect(fin()).toBeUndefined();
      for (const o of h.etat.outbox) o["status"] = "sent";
      await balayerHistoriqueReseau(MAINTENANT);
      expect(contenu()["etat"]).toBe("echue");
    });
  });

  describe("démenti après un rattrapage", () => {
    async function rattrapee() {
      const ligne = presentation({ statut: "terminee" });
      h.etat.reservations.push(reservation({ echueAt: d("2027-03-11T06:00:00+01:00") }));
      await balayerHistoriqueReseau(MAINTENANT);
      ligne.statut = "confirmee";
      ligne["confirmeeAt"] = d("2027-03-20T09:00:00+01:00");
      h.etat.reservations[0]!["valideeAt"] = d("2027-03-20T09:00:00+01:00");
      await balayerHistoriqueReseau(MAINTENANT);
      expect(envoiDe("echue-reservation")).toBeDefined();
      expect(envoiDe("validee")).toBeDefined();
      ligne.statut = "dementie";
      return ligne;
    }

    it("la période rouverte est refermée, une seule fois", async () => {
      await rattrapee();
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(1);
      expect(envoiDe("echue-dementi")?.etat).toBe("echue");
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(0);
    });

    it("validation abandonnée : la première fin vaut toujours", async () => {
      await rattrapee();
      h.etat.outbox.find((o) => o["eventId"] === eventIdHistorique(ID, "validee"))!["status"] =
        "gave_up";
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(0);
    });
  });

  describe("terminée sans fin calculable : fin de constat", () => {
    const RESILIE = d("2027-02-20T12:00:00+01:00");
    async function commencee() {
      const ligne = presentation();
      await balayerHistoriqueReseau(MAINTENANT);
      expect(h.etat.outbox).toHaveLength(2);
      ligne.statut = "terminee";
      return ligne;
    }
    const sent = () => {
      for (const o of h.etat.outbox) o["status"] = "sent";
    };

    it("contrat résilié : une seule, datée de la résiliation, début envoyé seulement", async () => {
      const ligne = await commencee();
      Object.assign(ligne.apporteur, { statut: "resilie", resilieAt: RESILIE });
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(0);
      sent();
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(1);
      expect(envoiDe("echue-constat")).toMatchObject({ etat: "echue", le: RESILIE.toISOString() });
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(0);
    });

    it.each([
      ["sans résiliation", null, MAINTENANT],
      ["résiliation à venir", d("2027-06-01T10:00:00Z"), MAINTENANT],
      ["résiliation avant la réception", d("2027-01-01T10:00:00Z"), RECUE],
    ])("%s", async (_n, resilieAt, attendu) => {
      const ligne = await commencee();
      Object.assign(ligne.apporteur, { resilieAt });
      await balayerHistoriqueReseau(MAINTENANT);
      expect(envoiDe("echue-constat")?.le).toBe(attendu.toISOString());
    });

    it("résiliation antérieure à l'extension : fin datée de l'extension, sans SIRET", async () => {
      const ligne = await commencee();
      const etendueAt = d("2027-02-15T01:00:00+01:00");
      h.etat.etablissements.push({
        presentationId: ID,
        siret: "10000000000017",
        entreprise: true,
        etendueAt,
      });
      Object.assign(ligne.apporteur, { resilieAt: d("2027-02-15T00:00:00+01:00") });
      await balayerHistoriqueReseau(MAINTENANT);
      expect(envoiDe("etendue")).toBeDefined();
      const fin = envoiDe("echue-constat");
      expect(fin?.le).toBe(etendueAt.toISOString());
      expect(fin).not.toHaveProperty("siret");
    });

    it("terme de réservation ramené avant la réception", async () => {
      await commencee();
      h.etat.reservations.push(reservation({ reserveeJusquAt: d("2027-01-05T10:00:00Z") }));
      await balayerHistoriqueReseau(MAINTENANT);
      expect(envoiDe("echue-constat")?.le).toBe(MAINTENANT.toISOString());
    });

    it("fin calculée à venir : pas de constat", async () => {
      const ligne = await commencee();
      ligne["confirmeeAt"] = d("2027-02-01T10:00:00Z");
      ligne["protegeeJusquAt"] = d("2027-08-01T10:00:00Z");
      await balayerHistoriqueReseau(MAINTENANT);
      expect(envoiDe("echue-constat")).toBeUndefined();
    });

    it("fin déjà en file : pas de constat, sauf si une validation l'a rouverte", async () => {
      await commencee();
      const enFile = (etape: Etape) =>
        h.etat.outbox.push({ eventId: eventIdHistorique(ID, etape), status: "sent" });
      enFile("echue-reservation");
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(0);
      enFile("validee");
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(1);
    });

    it("début abandonné ou absent : pas de constat", async () => {
      await commencee();
      for (const o of h.etat.outbox) o["status"] = "gave_up";
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(0);
      h.etat.outbox = [];
      h.etat.presentations[0]!["contactEnvoyeAt"] = null;
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(0);
    });
  });

  describe("déclaration en attente", () => {
    const attente = () => h.etat.attentes.push({ presentationId: ID, statut: "en_attente" });

    it("la fin part si le début est en file ; le reste est retenu", async () => {
      const ligne = presentation();
      await balayerHistoriqueReseau(MAINTENANT);
      attente();
      ligne.statut = "terminee";
      ligne["confirmeeAt"] = d("2027-02-01T10:00:00Z");
      ligne["protegeeJusquAt"] = d("2027-04-01T10:00:00Z");
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(1);
      expect(envoiDe("echue-protection")).toBeDefined();
      expect(envoiDe("validee")).toBeUndefined();
    });

    it("sans début en file : rien", async () => {
      presentation({ statut: "terminee", confirmeeAt: d("2027-02-01T10:00:00Z") });
      attente();
      await balayerHistoriqueReseau(MAINTENANT);
      expect(h.etat.outbox).toEqual([]);
    });
  });

  it("20 lignes par passage, et plus rien au-delà de 40 en attente", async () => {
    for (let i = 0; i < 30; i++) presentation({ id: `p${String(i).padStart(2, "0")}` });
    expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(20);
    expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(20);
    expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(0);
  });

  describe("attente de la file", () => {
    const remplir = (ligne: Record<string, unknown>) => {
      for (let i = 0; i < 40; i++)
        h.etat.outbox.push({ id: `f${i}`, eventId: `f${i}`, status: "failed", ...ligne });
      presentation();
    };

    it("40 lignes d'historique retenues pour dossier illisible ne comptent pas", async () => {
      remplir({
        eventType: "reseau_attribution_historique",
        lastError: MOTIF_HISTORIQUE_DOSSIER_ILLISIBLE,
      });
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(2);
    });

    it.each([
      ["historique neuf", { eventType: "reseau_attribution_historique", lastError: null }],
      ["historique, autre motif", { eventType: "reseau_attribution_historique", lastError: "x" }],
      ["autre type, neuf", { eventType: "autre", lastError: null }],
      ["autre type, même motif", { eventType: "autre", lastError: "MOTIF" }],
    ])("%s : compte toujours", async (_n, ligne) => {
      remplir({
        ...ligne,
        lastError:
          ligne.lastError === "MOTIF" ? MOTIF_HISTORIQUE_DOSSIER_ILLISIBLE : ligne.lastError,
      });
      expect((await balayerHistoriqueReseau(MAINTENANT)).ecrites).toBe(0);
    });
  });

  it.each(["P2021", "P1001"])("panne %s : ne lève pas", async (code) => {
    h.etat.panne = Object.assign(new Error("x"), { code });
    expect((await balayerHistoriqueReseau(MAINTENANT)).arret).not.toBeNull();
    expect(h.etat.outbox).toEqual([]);
  });
});

describe("envoi d'une ligne d'historique", () => {
  async function enFile() {
    presentation();
    await balayerHistoriqueReseau(MAINTENANT);
    return h.etat.outbox[0]!;
  }

  it("signée comme site-sync", async () => {
    const ligne = await enFile();
    const appel = vi.fn(async (_u: string, _i: RequestInit) => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", appel);
    expect((await emitOutboxRow(ligne["id"] as string)).status).toBe("sent");
    const [url, init] = appel.mock.calls[0]!;
    expect(url).toBe("https://crm.example.test/api/internal/site-sync");
    const entetes = init.headers as Record<string, string>;
    expect(entetes["X-Site-Signature"]).toBe(
      createHmac("sha256", "s".repeat(64))
        .update(`${entetes["X-Site-Timestamp"]}.${String(init.body)}`)
        .digest("hex"),
    );
  });

  it("drapeau refermé : reportée sans essai consommé ni appel", async () => {
    const ligne = await enFile();
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    vi.stubEnv("CRM_SYNC_RESEAU_HISTORIQUE_ENABLED", "false");
    expect((await emitOutboxRow(ligne["id"] as string)).status).toBe("skipped");
    expect(appel).not.toHaveBeenCalled();
    expect(ligne).toMatchObject({ status: "failed", attempts: 0 });
    expect((ligne["nextAttemptAt"] as Date).getTime()).toBeGreaterThan(Date.now());
  });

  it("apporteur écarté après la mise en file : jamais envoyée, jamais supprimée", async () => {
    const ligne = await enFile();
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    h.etat.ecartes.add(APPORTEUR);
    await emitOutboxRow(ligne["id"] as string);
    expect(appel).not.toHaveBeenCalled();
    expect(ligne["status"]).toBe("gave_up");
    expect(h.etat.outbox).toHaveLength(2);
  });

  it("dossier devenu essai après la mise en file : soldée, ni envoyée ni supprimée", async () => {
    const ligne = await enFile();
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    h.etat.essais.add(APPORTEUR);
    await emitOutboxRow(ligne["id"] as string);
    expect(appel).not.toHaveBeenCalled();
    expect(ligne).toMatchObject({ status: "gave_up", lastError: "bloquée : dossier d'essai" });
    expect(h.etat.outbox).toHaveLength(2);
  });

  it("caractère d'essai illisible : reportée sans essai consommé ni appel", async () => {
    const ligne = await enFile();
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    h.etat.panneEssai = true;
    expect((await emitOutboxRow(ligne["id"] as string)).status).toBe("skipped");
    expect(appel).not.toHaveBeenCalled();
    expect(ligne).toMatchObject({
      status: "failed",
      attempts: 0,
      lastError: "caractère d'essai illisible",
    });
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("dossier illisible : reportée sans essai consommé, puis envoyée une fois lisible", async () => {
    const ligne = await enFile();
    const appel = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", appel);
    h.etat.illisibles.add(APPORTEUR);
    expect((await emitOutboxRow(ligne["id"] as string)).status).toBe("skipped");
    expect(appel).not.toHaveBeenCalled();
    expect(ligne).toMatchObject({
      status: "failed",
      attempts: 0,
      lastError: MOTIF_HISTORIQUE_DOSSIER_ILLISIBLE,
    });
    expect(h.alerte).toHaveBeenCalledWith({
      kind: "reseau_canal",
      nature: "historique_illisible",
      detail: "dossier_illisible",
    });
    h.etat.illisibles.clear();
    expect((await emitOutboxRow(ligne["id"] as string)).status).toBe("sent");
  });

  it("503 : attendre, sans essai consommé", async () => {
    const ligne = await enFile();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response('{"error":"reseau_ingest_disabled"}', { status: 503 })),
    );
    await emitOutboxRow(ligne["id"] as string);
    expect(ligne).toMatchObject({ status: "failed", attempts: 0 });
  });
});
