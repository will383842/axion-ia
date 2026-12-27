import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot 5 — l'outil PROPOSE, le dirigeant valide : ce module n'écrit que des propositions.
// Base simulée en mémoire (unicité (presentationId, rendezVousCle) comprise).

type Ligne = Record<string, unknown>;
const bd = vi.hoisted(() => ({
  presentations: [] as Ligne[],
  reservations: [] as Ligne[],
  etablissements: [] as Ligne[],
  evenements: [] as Ligne[],
  rencontres: [] as Ligne[],
  reports: [] as Ligne[],
  adresses: [] as Ligne[],
  propositions: [] as Ligne[],
  avenants: [] as Ligne[],
  validations: [] as Ligne[],
  ecritures: 0,
  lecturesPresentations: 0,
  lecturesAvenants: 0,
  alertes: [] as Ligne[],
  /** Réception de la demande `appel_v4` d'où est née une présentation (`lireReceptionsAppel`). */
  receptions: new Map<string, Date>(),
}));

vi.mock("../reception-appel", () => ({
  lireReceptionsAppel: async (ids: readonly string[]) =>
    new Map([...bd.receptions].filter(([id]) => ids.includes(id))),
}));

vi.mock("../alerte-interne", () => ({
  alerteInterne: async (a: Ligne) => {
    bd.alertes.push(a);
    return true;
  },
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string | null | undefined) => (e ? `h:${e.trim().toLowerCase()}` : null),
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (v?.startsWith("enc:") ? v.slice(4) : v),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: {
      findMany: async ({
        where,
      }: {
        where: {
          id: { in: string[] };
          apporteurId?: { in: string[] };
          statut: string;
          recueAt?: { lte: Date; gte?: Date };
          OR?: [{ recueAt: { lte: Date } }, { id: { in: string[] } }];
        };
      }) => {
        // Lecture des présentations SANS ligne (par apporteur) : filtre large, sans identifiants.
        if (where.apporteurId)
          return bd.presentations.filter(
            (p) =>
              where.apporteurId!.in.includes(p.apporteurId as string) &&
              p.statut === where.statut &&
              (p.recueAt as Date).getTime() >= where.recueAt!.gte!.getTime(),
          );
        bd.lecturesPresentations += where.id.in.length;
        const avant = (p: Ligne, lte?: Date) =>
          !lte || (p.recueAt as Date).getTime() <= lte.getTime();
        return bd.presentations.filter(
          (p) =>
            where.id.in.includes(p.id as string) &&
            p.statut === where.statut &&
            (where.OR
              ? avant(p, where.OR[0].recueAt.lte) || where.OR[1].id.in.includes(p.id as string)
              : avant(p, where.recueAt?.lte)),
        );
      },
    },
    presentationReservation: {
      findMany: async ({
        where,
        take,
      }: {
        where: {
          presentationId: { in?: string[]; gt?: string };
          regle?: string | { in: string[] };
          echueAt?: null;
          valideeAt?: null;
          reserveeJusquAt?: { gte: Date };
        };
        take?: number;
      }) => {
        const w = where;
        const l = bd.reservations
          .filter((r) => {
            const pid = r.presentationId as string;
            if (w.presentationId?.in && !w.presentationId.in.includes(pid)) return false;
            if (w.presentationId?.gt !== undefined && !(pid > w.presentationId.gt)) return false;
            if (typeof w.regle === "string" && r.regle !== w.regle) return false;
            if (typeof w.regle === "object" && !w.regle.in.includes(r.regle as string))
              return false;
            if (w.echueAt === null && r.echueAt) return false;
            if (w.valideeAt === null && r.valideeAt) return false;
            if (
              w.reserveeJusquAt &&
              !((r.reserveeJusquAt as Date).getTime() >= w.reserveeJusquAt.gte.getTime())
            )
              return false;
            return true;
          })
          .sort((a, b) => ((a.presentationId as string) < (b.presentationId as string) ? -1 : 1));
        return take ? l.slice(0, take) : l;
      },
    },
    apporteurAvenant: {
      findMany: async ({
        where,
      }: {
        where: { apporteurId?: { in: string[] }; enregistreAt?: { gte?: Date } };
      }) => {
        bd.lecturesAvenants++;
        return bd.avenants.filter(
          (a) =>
            (!where.apporteurId || where.apporteurId.in.includes(a.apporteurId as string)) &&
            (!where.enregistreAt?.gte ||
              (a.enregistreAt as Date).getTime() >= where.enregistreAt.gte.getTime()),
        );
      },
    },
    presentationEtablissement: {
      findMany: async ({ where }: { where: { presentationId: { in: string[] } } }) =>
        bd.etablissements.filter((r) =>
          where.presentationId.in.includes(r.presentationId as string),
        ),
    },
    calendlyEvent: {
      findUnique: async ({ where }: { where: { id?: string; inviteeUri?: string } }) =>
        bd.evenements.find((e) =>
          where.inviteeUri !== undefined ? e.inviteeUri === where.inviteeUri : e.id === where.id,
        ) ?? null,
      findFirst: async ({ where }: { where: { eventUri: string } }) =>
        bd.evenements.find((e) => e.eventUri === where.eventUri) ?? null,
      findMany: async ({ where }: { where: { capturedAt: { gte: Date; lte: Date } } }) =>
        bd.evenements.filter(
          (e) =>
            e.enrichedAt &&
            (e.capturedAt as Date).getTime() >= where.capturedAt.gte.getTime() &&
            (e.capturedAt as Date).getTime() <= where.capturedAt.lte.getTime(),
        ),
    },
    calendlyReport: {
      findUnique: async ({
        where,
      }: {
        where: { nouvelEventUri?: string; ancienEventUri?: string };
      }) =>
        bd.reports.find((r) =>
          where.nouvelEventUri !== undefined
            ? r.nouvelEventUri === where.nouvelEventUri
            : r.ancienEventUri === where.ancienEventUri,
        ) ?? null,
    },
    rencontre: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        bd.rencontres.find((e) => e.id === where.id) ?? null,
      findMany: async ({ where }: { where: { createdAt: { gte: Date; lte: Date } } }) =>
        bd.rencontres.filter(
          (e) =>
            !e.calendlyEventId &&
            (e.createdAt as Date).getTime() >= where.createdAt.gte.getTime() &&
            (e.createdAt as Date).getTime() <= where.createdAt.lte.getTime(),
        ),
    },
    clientContactAdresse: {
      findMany: async ({ where }: { where: { emailHash: { in: string[] } } }) =>
        bd.adresses.filter((a) => where.emailHash.in.includes(a.emailHash as string)),
    },
    propositionRendezVousPresentation: {
      // Lot 5b : relecture des propositions créées (identifiant) pour la validation automatique.
      findMany: async ({
        where,
      }: {
        where: { presentationId: { in: string[] }; rendezVousCle: string };
      }) =>
        bd.propositions
          .filter(
            (p) =>
              where.presentationId.in.includes(p.presentationId as string) &&
              p.rendezVousCle === where.rendezVousCle,
          )
          .map((p) => ({
            id: `pr-${p.presentationId as string}`,
            presentationId: p.presentationId,
          })),
      createMany: async ({ data, skipDuplicates }: { data: Ligne[]; skipDuplicates?: boolean }) => {
        let count = 0;
        for (const d of data) {
          bd.ecritures++;
          if (
            bd.propositions.some(
              (p) => p.presentationId === d.presentationId && p.rendezVousCle === d.rendezVousCle,
            )
          ) {
            if (skipDuplicates) continue;
            throw Object.assign(new Error("Unique constraint"), { code: "P2002" });
          }
          bd.propositions.push({ ...d });
          count++;
        }
        return { count };
      },
    },
  },
}));

// Lot 5b : la validation automatique (AA1) passe par `validerParRendezVous` ; ici on l'espionne.
vi.mock("../validation-rendez-vous", async (orig) => ({
  ...(await orig<typeof import("../validation-rendez-vous")>()),
  validerParRendezVous: async (e: Record<string, unknown>) => {
    bd.validations.push(e);
    return { ok: true, message: "", avertissements: [] };
  },
}));

import {
  proposerPourRendezVous,
  reprendreRendezVousDuJourDEffet,
} from "../rapprochement-rendez-vous";

const SIRET_A = "73282932000074";
const SIRET_B = "73282932000041";
// Domaine assemblé : la garde des adresses en dur refuse un webmail écrit en toutes lettres.
const WEBMAIL = ["gmail", "com"].join(".");
const SAISIE = new Date("2026-11-01T10:00:00Z");
const PRIS = new Date("2026-11-05T10:00:00Z");

function presentation(id: string, o: Ligne = {}) {
  bd.presentations.push({
    id,
    apporteurId: `app-${id}`,
    siren: "732829320",
    statut: "reservee",
    personneEmail: "enc:dirigeant@acme-industrie.fr",
    personneEmailHash: "h:dirigeant@acme-industrie.fr",
    recueAt: SAISIE,
    ...o,
  });
  if (o.__sansReservation !== true)
    bd.reservations.push({
      presentationId: id,
      regle: "rendez_vous",
      reserveeJusquAt: new Date("2026-12-31T00:00:00Z"),
      echueAt: null,
      valideeAt: null,
    });
  bd.etablissements.push({
    presentationId: id,
    siret: SIRET_A,
    entreprise: false,
    exclus: [],
    etendueAt: null,
  });
}

function evenement(id: string, email: string | null, o: Ligne = {}) {
  bd.evenements.push({
    id,
    enrichedAt: new Date("2026-11-05T10:01:00Z"),
    status: "scheduled",
    // Création de NOTRE ligne (balayage) : ne doit JAMAIS servir de date de prise.
    capturedAt: new Date("2026-11-20T10:00:00Z"),
    startTime: new Date("2026-11-12T09:00:00Z"),
    rawPayload: {
      _refreshedAt: "2026-11-05T10:01:00Z",
      invitee: {
        created_at: PRIS.toISOString(),
        ...(email ? { email } : {}),
        questions_and_answers: [{ question: "Vous êtes ?", answer: "Un apporteur d'affaires" }],
      },
    },
    rencontre: null,
    ...o,
  });
}

function payload(email: string, creeLe: string | null, o: Ligne = {}) {
  return {
    _refreshedAt: "2026-11-05T10:01:00Z",
    invitee: { email, ...(creeLe ? { created_at: creeLe } : {}), questions_and_answers: [], ...o },
  };
}

beforeEach(() => {
  for (const k of Object.keys(bd) as (keyof typeof bd)[])
    if (Array.isArray(bd[k])) (bd[k] as unknown[]).length = 0;
  bd.ecritures = 0;
  bd.lecturesPresentations = 0;
  bd.receptions.clear();
  vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
  // Lot 5b : éteint par défaut dans chaque test (les stubs précédents persistent).
  delete process.env.APPORTEURS_RESERVATION_SUFFIT;
});

describe("proposerPourRendezVous", () => {
  // Lot 5 (fusionné) : un rendez-vous ANNULÉ est proposé quand même (le dépôt ne sait pas qui a
  // annulé) ; la validation le refuse, la console le marque « non tenu » (lot 6).
  it("Calendly « canceled » : proposé quand même (le lot 6 le marque et le refuse)", async () => {
    presentation("p1");
    evenement("e1", "dirigeant@acme-industrie.fr", { status: "canceled" });
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
  });

  describe("présentation née d'un contact appel_v4 déclaré à temps", () => {
    // Déclarée APRÈS la prise du rendez-vous (PRIS), mais la demande a été reçue avant.
    const DECLAREE = new Date("2026-11-06T10:00:00Z");

    it("rendez-vous pris après la réception de la demande : proposé", async () => {
      presentation("p1", { recueAt: DECLAREE });
      bd.receptions.set("p1", new Date("2026-11-04T10:00:00Z"));
      evenement("e1", "dirigeant@acme-industrie.fr");
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
      expect(bd.propositions[0]).toMatchObject({ presentationId: "p1", motif: "email_exact" });
    });

    it("rendez-vous pris avant la réception de la demande : rien", async () => {
      presentation("p1", { recueAt: DECLAREE });
      bd.receptions.set("p1", new Date("2026-11-05T10:00:01Z"));
      evenement("e1", "dirigeant@acme-industrie.fr");
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
      expect(bd.propositions).toHaveLength(0);
    });

    it("déclaration tardive ou absente (aucune réception lue) : rien, comme avant", async () => {
      presentation("p1", { recueAt: DECLAREE });
      evenement("e1", "dirigeant@acme-industrie.fr");
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
      expect(bd.propositions).toHaveLength(0);
    });
  });

  it("Calendly « no_show » : rien n'est proposé", async () => {
    presentation("p1");
    evenement("e1", "dirigeant@acme-industrie.fr", { status: "no_show" });
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
    expect(bd.propositions).toHaveLength(0);
  });

  for (const statut of ["absent", "reporte"]) {
    it(`rencontre « ${statut} » (liée à l'événement, ou seule) : rien n'est proposé`, async () => {
      presentation("p1");
      evenement("e1", "dirigeant@acme-industrie.fr", {
        status: "scheduled",
        rencontre: { statut, client: null },
      });
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
      bd.rencontres.push({
        id: "r1",
        createdAt: PRIS,
        debutPrevu: null,
        statut,
        calendlyEventId: null,
        client: null,
        participants: [{ emailHash: "h:dirigeant@acme-industrie.fr" }],
      });
      expect(await proposerPourRendezVous({ rencontreId: "r1" })).toBe(0);
      expect(bd.propositions).toHaveLength(0);
    });
  }

  it("même adresse : propose (email_exact), sans rien valider", async () => {
    presentation("p1");
    evenement("e1", "dirigeant@acme-industrie.fr");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
    expect(bd.propositions).toHaveLength(1);
    expect(bd.propositions[0]).toMatchObject({
      presentationId: "p1",
      rendezVousCle: "calendly:e1",
      motif: "email_exact",
      apporteurCite: true,
    });
    expect(bd.reservations[0]!.valideeAt).toBeNull();
  });

  it("interrupteur éteint : rien, et aucune lecture", async () => {
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "TRUE");
    presentation("p1");
    evenement("e1", "dirigeant@acme-industrie.fr");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
    expect(bd.ecritures).toBe(0);
  });

  it("adresse non confirmée par Calendly, ou événement non enrichi : rien", async () => {
    presentation("p1");
    evenement("sans-adresse", null);
    evenement("non-enrichi", "dirigeant@acme-industrie.fr", { enrichedAt: null });
    expect(await proposerPourRendezVous({ calendlyEventId: "sans-adresse" })).toBe(0);
    expect(await proposerPourRendezVous({ calendlyEventId: "non-enrichi" })).toBe(0);
    expect(bd.propositions).toHaveLength(0);
  });

  it("rejeu : pas de doublon", async () => {
    presentation("p1");
    evenement("e1", "dirigeant@acme-industrie.fr");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
    expect(bd.propositions).toHaveLength(1);
  });

  it("une autre personne du même domaine professionnel : proposée (meme_entreprise)", async () => {
    presentation("p1");
    evenement("e1", "assistante@acme-industrie.fr");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
    expect(bd.propositions[0]).toMatchObject({ motif: "meme_entreprise" });
  });

  it("un domaine de webmail ne rapproche personne", async () => {
    presentation("p1", {
      personneEmail: "enc:a@tutanota.com",
      personneEmailHash: "h:a@tutanota.com",
    });
    evenement("e1", "b@tutanota.com");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
  });

  it("une rencontre dont la fiche client porte le même SIRET : proposée (meme_siren)", async () => {
    presentation("p1");
    bd.rencontres.push({
      id: "r1",
      createdAt: PRIS,
      debutPrevu: new Date("2026-11-12T09:00:00Z"),
      calendlyEventId: null,
      calendlyEvent: null,
      client: { siren: "732829320", siret: SIRET_A },
      participants: [],
    });
    expect(await proposerPourRendezVous({ rencontreId: "r1" })).toBe(1);
    expect(bd.propositions[0]).toMatchObject({
      motif: "meme_siren",
      rendezVousCle: "rencontre:r1",
    });
  });

  it("un autre SIRET du même SIREN : non proposée", async () => {
    presentation("p1");
    bd.rencontres.push({
      id: "r1",
      createdAt: PRIS,
      debutPrevu: null,
      calendlyEventId: null,
      calendlyEvent: null,
      client: { siren: "732829320", siret: SIRET_B },
      participants: [],
    });
    expect(await proposerPourRendezVous({ rencontreId: "r1" })).toBe(0);
  });

  it("deux apporteurs : une proposition chacun (aucun ordre garanti : l'affichage trie sur recueAt)", async () => {
    presentation("recente", { recueAt: new Date("2026-11-03T10:00:00Z") });
    presentation("ancienne", { recueAt: new Date("2026-11-01T10:00:00Z") });
    evenement("e1", "dirigeant@acme-industrie.fr");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(2);
    expect(bd.propositions.map((p) => p.presentationId).sort()).toEqual(["ancienne", "recente"]);
  });

  it("rendez-vous pris avant la saisie : rien ; après la fin de la réservation : rien", async () => {
    presentation("p1");
    evenement("avant", "dirigeant@acme-industrie.fr", {
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-10-30T10:00:00Z"),
    });
    evenement("apres", "dirigeant@acme-industrie.fr", {
      rawPayload: payload("dirigeant@acme-industrie.fr", "2027-01-15T10:00:00Z"),
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "avant" })).toBe(0);
    expect(await proposerPourRendezVous({ calendlyEventId: "apres" })).toBe(0);
  });

  it("rendez-vous à venir (pas encore tenu) : proposé quand même", async () => {
    presentation("p1");
    evenement("e1", "dirigeant@acme-industrie.fr", {
      startTime: new Date("2999-01-01T09:00:00Z"),
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
  });

  it("présentation sans ligne de réservation, ou non « réservée » : rien", async () => {
    presentation("sans", { __sansReservation: true });
    presentation("confirmee", { statut: "confirmee" });
    evenement("e1", "dirigeant@acme-industrie.fr");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
  });

  it("type de rendez-vous sans la question d'origine : rapproché quand même, apporteurCite faux", async () => {
    presentation("p1");
    evenement("e1", "dirigeant@acme-industrie.fr", {
      rawPayload: payload("dirigeant@acme-industrie.fr", PRIS.toISOString()),
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
    expect(bd.propositions[0]).toMatchObject({ apporteurCite: false });
  });

  it("la réponse « Un apporteur d'affaires » ne rapproche rien à elle seule", async () => {
    presentation("p1");
    evenement("e1", "inconnu@autre-societe.fr");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
  });

  it("proposition écartée : jamais recréée", async () => {
    presentation("p1");
    evenement("e1", "dirigeant@acme-industrie.fr");
    bd.propositions.push({
      presentationId: "p1",
      rendezVousCle: "calendly:e1",
      ecarteeAt: new Date("2026-11-06T10:00:00Z"),
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
    expect(bd.propositions).toHaveLength(1);
    expect(bd.propositions[0]!.ecarteeAt).toBeInstanceOf(Date);
  });

  it("découvert par le balayage APRÈS la saisie, mais réservé AVANT : rien", async () => {
    presentation("p1"); // saisie le 1er novembre
    evenement("e1", "dirigeant@acme-industrie.fr", {
      capturedAt: new Date("2026-11-03T10:00:00Z"), // découvert après la saisie
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-10-31T10:00:00Z"), // pris avant
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
  });

  it("pas de date de prise dans la charge confirmée : rien (jamais capturedAt)", async () => {
    presentation("p1");
    evenement("e1", "dirigeant@acme-industrie.fr", {
      rawPayload: payload("dirigeant@acme-industrie.fr", null),
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
  });

  it("charge stockée non confirmée par l'API (sans _refreshedAt) : rien ; fournie par l'enrichissement : ok", async () => {
    presentation("p1");
    const brute = payload("dirigeant@acme-industrie.fr", PRIS.toISOString());
    evenement("e1", "dirigeant@acme-industrie.fr", {
      rawPayload: { invitee: brute.invitee },
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
    expect(await proposerPourRendezVous({ calendlyEventId: "e1", invitee: brute.invitee })).toBe(1);
  });

  it("absent (no_show) : rien ; annulé (colonne ou invité) : proposé, le dirigeant tranche", async () => {
    presentation("p1");
    evenement("abs", "dirigeant@acme-industrie.fr", { status: "no_show" });
    expect(await proposerPourRendezVous({ calendlyEventId: "abs" })).toBe(0);
    evenement("col", "dirigeant@acme-industrie.fr", { status: "canceled" });
    evenement("inv", "dirigeant@acme-industrie.fr", {
      rawPayload: payload("dirigeant@acme-industrie.fr", PRIS.toISOString(), {
        status: "canceled",
      }),
    });
    for (const id of ["col", "inv"])
      expect(await proposerPourRendezVous({ calendlyEventId: id })).toBe(1);
    expect(bd.propositions.map((p) => p.rendezVousCle).sort()).toEqual([
      "calendly:col",
      "calendly:inv",
    ]);
  });

  it("report fait depuis notre site (calendly_reports, sans old_invitee), réservé à l'origine avant la saisie : rien", async () => {
    presentation("p1"); // saisie le 1er novembre
    evenement("ancien", "dirigeant@acme-industrie.fr", {
      eventUri: "https://api.calendly.com/scheduled_events/ANCIEN",
      status: "canceled",
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-10-30T10:00:00Z"),
    });
    evenement("nouveau", "dirigeant@acme-industrie.fr", {
      eventUri: "https://api.calendly.com/scheduled_events/NOUVEAU",
      startTime: new Date("2026-12-01T09:00:00Z"),
      rawPayload: payload("dirigeant@acme-industrie.fr", PRIS.toISOString()),
    });
    bd.reports.push({
      ancienEventUri: "https://api.calendly.com/scheduled_events/ANCIEN",
      nouvelEventUri: "https://api.calendly.com/scheduled_events/NOUVEAU",
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "nouveau" })).toBe(0);
    // L'ancienne réservation d'un report n'est jamais proposée elle-même.
    expect(await proposerPourRendezVous({ calendlyEventId: "ancien" })).toBe(0);
  });

  it("ancienne réservation d'un report (lien Calendly `rescheduled`, ou calendly_reports), prise APRÈS la saisie : rien", async () => {
    presentation("p1");
    evenement("calendly", "dirigeant@acme-industrie.fr", {
      status: "canceled",
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-11-03T10:00:00Z", {
        rescheduled: true,
      }),
    });
    evenement("site", "dirigeant@acme-industrie.fr", {
      eventUri: "https://api.calendly.com/scheduled_events/ANCIEN",
      status: "canceled",
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-11-03T10:00:00Z"),
    });
    bd.reports.push({
      ancienEventUri: "https://api.calendly.com/scheduled_events/ANCIEN",
      nouvelEventUri: "https://api.calendly.com/scheduled_events/NOUVEAU",
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "calendly" })).toBe(0);
    expect(await proposerPourRendezVous({ calendlyEventId: "site" })).toBe(0);
  });

  it("report fait depuis notre site, réservé à l'origine APRÈS la saisie : proposé (date d'origine)", async () => {
    presentation("p1");
    evenement("ancien", "dirigeant@acme-industrie.fr", {
      eventUri: "https://api.calendly.com/scheduled_events/ANCIEN",
      status: "canceled",
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-11-03T10:00:00Z"),
    });
    evenement("nouveau", "dirigeant@acme-industrie.fr", {
      eventUri: "https://api.calendly.com/scheduled_events/NOUVEAU",
      startTime: new Date("2026-12-01T09:00:00Z"),
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-11-20T10:00:00Z"),
    });
    bd.reports.push({
      ancienEventUri: "https://api.calendly.com/scheduled_events/ANCIEN",
      nouvelEventUri: "https://api.calendly.com/scheduled_events/NOUVEAU",
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "nouveau" })).toBe(1);
    expect(bd.propositions[0]!.prisAt).toEqual(new Date("2026-11-03T10:00:00Z"));
  });

  it("reporté après la saisie, réservé à l'origine avant : rien", async () => {
    presentation("p1"); // saisie le 1er novembre
    evenement("ancien", "dirigeant@acme-industrie.fr", {
      inviteeUri: "https://api.calendly.com/invitees/ANCIEN",
      status: "canceled",
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-10-30T10:00:00Z"), // pris avant
    });
    evenement("nouveau", "dirigeant@acme-industrie.fr", {
      startTime: new Date("2026-12-01T09:00:00Z"),
      rawPayload: payload("dirigeant@acme-industrie.fr", PRIS.toISOString(), {
        old_invitee: "https://api.calendly.com/invitees/ANCIEN",
      }),
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "nouveau" })).toBe(0);
  });

  it("reporté, réservé à l'origine APRÈS la saisie : proposé (date de la première réservation)", async () => {
    presentation("p1");
    evenement("ancien", "dirigeant@acme-industrie.fr", {
      inviteeUri: "https://api.calendly.com/invitees/ANCIEN",
      status: "canceled",
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-11-03T10:00:00Z"),
    });
    evenement("nouveau", "dirigeant@acme-industrie.fr", {
      startTime: new Date("2026-12-01T09:00:00Z"),
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-11-20T10:00:00Z", {
        old_invitee: "https://api.calendly.com/invitees/ANCIEN",
      }),
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "nouveau" })).toBe(1);
    expect(bd.propositions[0]!.prisAt).toEqual(new Date("2026-11-03T10:00:00Z"));
  });

  it("report en chaîne : on remonte jusqu'à la première réservation", async () => {
    presentation("p1");
    evenement("a", "dirigeant@acme-industrie.fr", {
      inviteeUri: "https://api.calendly.com/invitees/A",
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-10-30T10:00:00Z"),
    });
    evenement("b", "dirigeant@acme-industrie.fr", {
      inviteeUri: "https://api.calendly.com/invitees/B",
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-11-10T10:00:00Z", {
        old_invitee: "https://api.calendly.com/invitees/A",
      }),
    });
    evenement("c", "dirigeant@acme-industrie.fr", {
      startTime: new Date("2026-12-01T09:00:00Z"),
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-11-15T10:00:00Z", {
        old_invitee: "https://api.calendly.com/invitees/B",
      }),
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "c" })).toBe(0);
  });

  it("reporté, ancienne réservation introuvable ou non confirmée : rien", async () => {
    presentation("p1");
    evenement("orphelin", "dirigeant@acme-industrie.fr", {
      startTime: new Date("2026-12-01T09:00:00Z"),
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-11-20T10:00:00Z", {
        old_invitee: "https://api.calendly.com/invitees/INCONNU",
      }),
    });
    evenement("ancien", "dirigeant@acme-industrie.fr", {
      inviteeUri: "https://api.calendly.com/invitees/BRUT",
      rawPayload: { invitee: { created_at: "2026-11-03T10:00:00Z" } }, // sans _refreshedAt
    });
    evenement("nouveau", "dirigeant@acme-industrie.fr", {
      startTime: new Date("2026-12-01T09:00:00Z"),
      rawPayload: payload("dirigeant@acme-industrie.fr", "2026-11-20T10:00:00Z", {
        old_invitee: "https://api.calendly.com/invitees/BRUT",
      }),
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "orphelin" })).toBe(0);
    expect(await proposerPourRendezVous({ calendlyEventId: "nouveau" })).toBe(0);
  });

  it("rencontre absente ou reportée alors que l'événement Calendly est scheduled : rien", async () => {
    presentation("p1");
    for (const statut of ["absent", "reporte"]) {
      bd.evenements.length = 0;
      evenement(`ev-${statut}`, "dirigeant@acme-industrie.fr", {
        rencontre: { statut, client: null },
      });
      expect(await proposerPourRendezVous({ calendlyEventId: `ev-${statut}` })).toBe(0);
    }
    bd.evenements.length = 0;
    evenement("ev-ok", "dirigeant@acme-industrie.fr", {
      rencontre: { statut: "planifie", client: null },
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "ev-ok" })).toBe(1);
  });

  it("rencontre saisie à la main absente ou reportée : rien ; annulée : proposée", async () => {
    presentation("p1");
    bd.rencontres.push({
      id: "r-annule",
      statut: "annule",
      createdAt: PRIS,
      debutPrevu: new Date("2026-11-12T09:00:00Z"),
      calendlyEventId: null,
      client: null,
      participants: [{ emailHash: "h:dirigeant@acme-industrie.fr" }],
    });
    expect(await proposerPourRendezVous({ rencontreId: "r-annule" })).toBe(1);
    for (const statut of ["absent", "reporte"]) {
      bd.rencontres.length = 0;
      bd.rencontres.push({
        id: `r-${statut}`,
        statut,
        createdAt: PRIS,
        debutPrevu: new Date("2026-11-12T09:00:00Z"),
        calendlyEventId: null,
        client: null,
        participants: [{ emailHash: "h:dirigeant@acme-industrie.fr" }],
      });
      expect(await proposerPourRendezVous({ rencontreId: `r-${statut}` })).toBe(0);
    }
  });

  it("startTime antérieur à la prise : rien", async () => {
    presentation("p1");
    evenement("e1", "dirigeant@acme-industrie.fr", {
      startTime: new Date("2026-11-04T09:00:00Z"), // PRIS = 5 novembre
    });
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
  });

  it("présentation déjà validée, échue ou d'une autre règle : rien", async () => {
    presentation("validee");
    presentation("echue");
    presentation("autre");
    bd.reservations.find((r) => r.presentationId === "validee")!.valideeAt = new Date();
    bd.reservations.find((r) => r.presentationId === "echue")!.echueAt = new Date();
    bd.reservations.find((r) => r.presentationId === "autre")!.regle = "ancienne";
    evenement("e1", "dirigeant@acme-industrie.fr");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
  });

  it("plus de 500 réservations ouvertes : aucune n'est perdue (pagination)", async () => {
    for (let i = 0; i < 1203; i++) {
      presentation(`x${String(i).padStart(5, "0")}`, {
        personneEmail: `enc:p${i}@autre${i}.fr`,
        personneEmailHash: `h:p${i}@autre${i}.fr`,
      });
    }
    presentation("zz-cible"); // sort en dernier : au-delà de toute page ou plafond
    evenement("e1", "dirigeant@acme-industrie.fr");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
    expect(bd.propositions[0]).toMatchObject({ presentationId: "zz-cible" });
    expect(bd.lecturesPresentations).toBe(1204);
  });

  it("fiche client d'un AUTRE SIREN au même domaine : pas de rapprochement par domaine", async () => {
    presentation("p1");
    evenement("e1", "assistante@acme-industrie.fr");
    bd.evenements[0]!["rencontre"] = { client: { siren: "123456789", siret: null } };
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
  });

  it("l'erreur envoyée à Sentry ne porte ni cause ni arguments", async () => {
    const { erreurRapprochement } = await import("../rapprochement-rendez-vous");
    const brute = Object.assign(new Error("Invalid invocation emailHash: h:a@b.fr"), {
      code: "P2010",
    });
    const e = erreurRapprochement(brute);
    expect(e.message).toBe("rapprochement : P2010");
    expect(e.cause).toBeUndefined();
  });
});

// Lot 5b (contrat 2.11) : la réservation suffit. Interrupteur APPORTEURS_RESERVATION_SUFFIT.
describe("proposerPourRendezVous : règle « reservation » (lot 5b)", () => {
  // Une ligne « reservation » appartient à un apporteur signé en 2.11 (le jugement se lit sur le contrat).
  const ligneReservation = () => {
    bd.reservations[bd.reservations.length - 1]!.regle = "reservation";
    const p = bd.presentations[bd.presentations.length - 1]!;
    p.apporteur = {
      ...(p.apporteur as Ligne | undefined),
      signatureApporteur: { version: "2.11" },
    };
  };

  describe("interrupteur 5b allumé, ligne « reservation »", () => {
    beforeEach(() => vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true"));

    it("absent (no_show) : proposé (une absence ne change rien)", async () => {
      presentation("p1");
      ligneReservation();
      evenement("e1", "dirigeant@acme-industrie.fr", { status: "no_show" });
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
    });

    for (const statut of ["absent", "reporte"]) {
      it(`rencontre « ${statut} » : proposée`, async () => {
        presentation("p1");
        ligneReservation();
        evenement("e1", "dirigeant@acme-industrie.fr", {
          status: "scheduled",
          rencontre: { statut, client: null },
        });
        expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
      });
    }

    it("ancienne réservation d'un report : proposée aussi (la première prise reste la date d'origine)", async () => {
      presentation("p1");
      ligneReservation();
      evenement("e1", "dirigeant@acme-industrie.fr", { eventUri: "ev/ancien" });
      bd.reports.push({ ancienEventUri: "ev/ancien", nouvelEventUri: "ev/nouveau" });
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
    });

    it("la fenêtre de 60 jours reste exigée : réservation avant la saisie, rien", async () => {
      presentation("p1", { recueAt: new Date("2026-11-06T10:00:00Z") });
      ligneReservation();
      evenement("e1", "dirigeant@acme-industrie.fr", { status: "no_show" });
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
    });
  });

  describe("2.6 / 2.8 / 2.9 inchangés, interrupteur éteint = comportement actuel", () => {
    it("ligne « rendez_vous », 5b allumé : un no_show n'est toujours pas proposé", async () => {
      vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
      presentation("p1");
      evenement("e1", "dirigeant@acme-industrie.fr", { status: "no_show" });
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
    });

    it("ligne « reservation », 5b ÉTEINT : un no_show n'est pas proposé", async () => {
      presentation("p1");
      ligneReservation();
      evenement("e1", "dirigeant@acme-industrie.fr", { status: "no_show" });
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
    });

    it("5b éteint : le rapprochement ne valide jamais rien (aucun appel de validation)", async () => {
      presentation("p1");
      ligneReservation();
      evenement("e1", "dirigeant@acme-industrie.fr");
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
      expect(bd.validations).toHaveLength(0);
      expect(bd.reservations[0]!.valideeAt).toBeNull();
    });
  });

  describe("AA1 : validation automatique seulement pour une adresse professionnelle sûre", () => {
    const avec = (o: Ligne = {}) => {
      vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
      presentation("p1", { apporteur: { emailHash: "h:paul@exemple.fr" }, ...o });
      ligneReservation();
    };

    it("adresse professionnelle déclarée : validée par l'acteur système, sans clic", async () => {
      avec();
      evenement("e1", "Dirigeant@acme-industrie.fr");
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
      expect(bd.validations).toHaveLength(1);
      expect(bd.validations[0]).toMatchObject({
        presentationId: "p1",
        rendezVousCle: "calendly:e1",
        source: "calendly",
        acteurId: "systeme:reservation",
      });
    });

    it("même domaine professionnel que l'adresse déclarée : validée", async () => {
      avec();
      evenement("e1", "autre.personne@acme-industrie.fr");
      await proposerPourRendezVous({ calendlyEventId: "e1" });
      expect(bd.validations).toHaveLength(1);
    });

    it("gmail identique à l'adresse déclarée : proposition seulement, jamais validée", async () => {
      avec({ personneEmail: "enc:marie@gmail.com", personneEmailHash: "h:marie@gmail.com" });
      evenement("e1", `marie@${WEBMAIL}`);
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
      expect(bd.propositions).toHaveLength(1);
      expect(bd.validations).toHaveLength(0);
    });

    it("domaine inconnu : proposition seulement", async () => {
      avec();
      evenement("e1", "x@autre-societe.fr");
      await proposerPourRendezVous({ calendlyEventId: "e1" });
      expect(bd.validations).toHaveLength(0);
    });

    it("adresse de l'apporteur : proposition seulement, même professionnelle et déclarée", async () => {
      avec({
        personneEmail: "enc:paul@exemple.fr",
        personneEmailHash: "h:paul@exemple.fr",
      });
      evenement("e1", "paul@exemple.fr");
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
      expect(bd.validations).toHaveLength(0);
    });

    it("rendez-vous rattaché seulement par la fiche client (pas d'adresse ni de domaine) : proposition", async () => {
      avec({ personneEmail: "enc:marie@gmail.com", personneEmailHash: "h:marie@gmail.com" });
      bd.adresses.push(
        { emailHash: "h:marie@gmail.com", contact: { clientId: "c1" } },
        { emailHash: "h:dirigeant@acme-industrie.fr", contact: { clientId: "c1" } },
      );
      evenement("e1", "dirigeant@acme-industrie.fr");
      await proposerPourRendezVous({ calendlyEventId: "e1" });
      expect(bd.propositions).toHaveLength(1);
      expect(bd.validations).toHaveLength(0);
    });

    it("dossier d'essai (SIREN de la Société) : proposition seulement, jamais validée sans clic", async () => {
      avec({ apporteur: { emailHash: "h:paul@exemple.fr", siren: "108018631" } });
      evenement("e1", "dirigeant@acme-industrie.fr");
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
      expect(bd.validations).toHaveLength(0);
    });

    it("deux déclarations candidates pour la même réservation : aucune validée, les deux proposées", async () => {
      avec();
      presentation("p2", {
        apporteurId: "app-autre",
        apporteur: { emailHash: "h:luc@exemple.fr", signatureApporteur: { version: "2.11" } },
        personneEmail: "enc:direction@acme-industrie.fr",
        personneEmailHash: "h:direction@acme-industrie.fr",
      });
      bd.reservations.find((r) => r.presentationId === "p2")!.regle = "reservation";
      // Un AUTRE établissement de la même entreprise (contrat 2.6 : par établissement).
      bd.etablissements.find((r) => r.presentationId === "p2")!.siret = SIRET_B;
      evenement("e1", "dirigeant@acme-industrie.fr");
      expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(2);
      expect(bd.validations).toHaveLength(0);
    });

    it("une proposition déjà créée (rejeu) ne revalide pas", async () => {
      avec();
      evenement("e1", "dirigeant@acme-industrie.fr");
      await proposerPourRendezVous({ calendlyEventId: "e1" });
      await proposerPourRendezVous({ calendlyEventId: "e1" });
      expect(bd.validations).toHaveLength(1);
    });
  });
});

// Contrat 2.11, art. 3.2 : l'attribution est définitive dès la RÉSERVATION, même si le rendez-vous est
// ensuite annulé. Le jugement se lit sur le CONTRAT (signature, avenant), pas sur la ligne écrite à la saisie
// (qui dit « rendez_vous » quand elle a été écrite interrupteur éteint).
describe("proposerPourRendezVous : ligne « rendez_vous » d'un contrat 2.11 (lot J2)", () => {
  const avec = (version: string | null) =>
    presentation("p1", {
      apporteur: {
        emailHash: "h:paul@exemple.fr",
        signatureApporteur: version ? { version } : null,
      },
    });

  it("contrat 2.11, ligne « rendez_vous », annulé avant le rapprochement, 5b allumé : proposé", async () => {
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    avec("2.11");
    evenement("e1", "dirigeant@acme-industrie.fr", {
      status: "scheduled",
      rencontre: { statut: "reporte", client: null },
    });
    // La ligne n'a pas été réécrite : elle dit toujours « rendez_vous ».
    expect(bd.reservations[0]!.regle).toBe("rendez_vous");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
  });

  it("contrat 2.11, ligne « rendez_vous », no_show, 5b allumé : proposé aussi", async () => {
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    avec("2.11");
    evenement("e1", "dirigeant@acme-industrie.fr", { status: "no_show" });
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
  });

  it("contrat 2.8, ligne « rendez_vous », 5b allumé : un no_show n'est toujours pas proposé (comme avant)", async () => {
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    avec("2.8");
    evenement("e1", "dirigeant@acme-industrie.fr", { status: "no_show" });
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
    expect(bd.propositions).toHaveLength(0);
  });

  it("contrat 2.11, ligne « rendez_vous », 5b ÉTEINT : comportement actuel, un no_show n'est pas proposé", async () => {
    avec("2.11");
    evenement("e1", "dirigeant@acme-industrie.fr", { status: "no_show" });
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
  });

  it("contrat 2.6 (aucune ligne de réservation) : rien n'est proposé", async () => {
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    presentation("p1", { __sansReservation: true });
    evenement("e1", "dirigeant@acme-industrie.fr");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
  });
});

// Contrat signé avant la 2.8, présentation encore en attente sans ligne de réservation : un rendez-vous réservé à
// compter de la prise d'effet d'un avenant 2.11 ou plus suit la règle de cet avenant.
describe("proposerPourRendezVous : présentation SANS ligne de réservation", () => {
  const poser = (o: Ligne = {}, version = "2.6") =>
    presentation("p1", {
      __sansReservation: true,
      apporteur: { emailHash: "h:paul@exemple.fr", signatureApporteur: { version } },
      ...o,
    });
  const avenant = (versionCible: string, enregistreAt: string, statut = "enregistre") =>
    bd.avenants.push({
      apporteurId: "app-p1",
      statut,
      versionCible,
      enregistreAt: new Date(enregistreAt),
    });
  beforeEach(() => {
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    evenement("e1", "dirigeant@acme-industrie.fr");
  });
  const proposer = () => proposerPourRendezVous({ calendlyEventId: "e1" });

  it.each(["2.13", "2.11"])("avenant %s en vigueur : proposée, puis validée", async (cible) => {
    poser();
    avenant(cible, "2026-11-03T10:00:00Z");
    expect(await proposer()).toBe(1);
    expect(bd.validations).toMatchObject([{ presentationId: "p1", rendezVousCle: "calendly:e1" }]);
    // Aucune ligne créée par le rapprochement : la confirmation par le silence continue de courir.
    expect(bd.reservations).toHaveLength(0);
    expect(await proposer()).toBe(0);
    expect(bd.validations).toHaveLength(1);
  });

  it.each<[string, () => void]>([
    ["sans avenant", () => poser()],
    ["avenant 2.8 seulement", () => (poser(), avenant("2.8", "2026-11-03T10:00:00Z"))],
    [
      "avenant qui prend effet APRÈS la réservation",
      () => (poser(), avenant("2.13", "2026-11-06T10:00:00Z")),
    ],
    [
      "avenant seulement accepté",
      () => (poser(), avenant("2.13", "2026-11-03T10:00:00Z", "accepte")),
    ],
    [
      "contrat signé en 2.9 (hors exception)",
      () => (poser({}, "2.9"), avenant("2.13", "2026-11-03T10:00:00Z")),
    ],
    [
      "réservé après le 60e jour",
      () => (
        poser({ recueAt: new Date("2026-09-06T10:00:00Z") }),
        avenant("2.13", "2026-11-03T10:00:00Z")
      ),
    ],
    [
      "réservé avant la déclaration",
      () => (
        poser({ recueAt: new Date("2026-11-05T11:00:00Z") }),
        avenant("2.13", "2026-11-03T10:00:00Z")
      ),
    ],
    [
      "déjà confirmée",
      () => (poser({ statut: "confirmee" }), avenant("2.13", "2026-11-03T10:00:00Z")),
    ],
  ])("%s : rien n'est proposé", async (_nom, semer) => {
    semer();
    expect(await proposer()).toBe(0);
    expect(bd.validations).toHaveLength(0);
  });

  it("« la réservation suffit » éteint : rien, comme avant", async () => {
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "false");
    poser();
    avenant("2.13", "2026-11-03T10:00:00Z");
    bd.lecturesAvenants = 0;
    expect(await proposer()).toBe(0);
    expect(bd.lecturesAvenants).toBe(0);
    expect(await reprendreRendezVousDuJourDEffet(new Date("2026-11-06T04:00:00Z"))).toBe(0);
    expect(bd.lecturesAvenants).toBe(0);
  });

  describe("rendez-vous réservé le jour de la notification, avant elle", () => {
    const LENDEMAIN = new Date("2026-11-06T04:00:00Z");
    const matin = (id: string, email: string) =>
      evenement(id, email, { capturedAt: new Date("2026-11-05T10:00:30Z") });
    beforeEach(() => {
      bd.evenements.length = 0;
      matin("e1", "dirigeant@acme-industrie.fr");
      poser();
    });

    it("invisible le matin, proposé au passage suivant, une seule fois", async () => {
      expect(await proposer()).toBe(0); // l'avenant n'est pas encore enregistré
      avenant("2.13", "2026-11-05T15:00:00Z");
      expect(await reprendreRendezVousDuJourDEffet(LENDEMAIN)).toBe(1);
      expect(bd.validations).toHaveLength(1);
      expect(await reprendreRendezVousDuJourDEffet(LENDEMAIN)).toBe(0);
      expect(bd.validations).toHaveLength(1);
    });

    it("la veille de l'effet, un avenant 2.8 ou un avenant ancien : rien n'est repris", async () => {
      avenant("2.13", "2026-11-06T09:00:00Z");
      expect(await reprendreRendezVousDuJourDEffet(new Date("2026-11-07T04:00:00Z"))).toBe(0);
      bd.avenants.length = 0;
      avenant("2.8", "2026-11-05T15:00:00Z");
      expect(await reprendreRendezVousDuJourDEffet(LENDEMAIN)).toBe(0);
      bd.avenants.length = 0;
      avenant("2.13", "2026-11-05T15:00:00Z");
      expect(await reprendreRendezVousDuJourDEffet(new Date("2027-02-01T04:00:00Z"))).toBe(0);
      expect(bd.propositions).toHaveLength(0);
    });

    it("un rendez-vous en échec n'empêche pas les suivants, et l'échec remonte", async () => {
      bd.evenements.unshift({
        id: "e0",
        capturedAt: new Date("2026-11-05T09:00:00Z"),
        enrichedAt: new Date("2026-11-05T09:00:00Z"),
        get status() {
          throw new Error("illisible");
        },
      });
      avenant("2.13", "2026-11-05T15:00:00Z");
      await expect(reprendreRendezVousDuJourDEffet(LENDEMAIN)).rejects.toThrow("rapprochement");
      expect(bd.propositions).toHaveLength(1);
    });
  });

  describe("rendez-vous reçu après la confirmation", () => {
    const confirmee = (o: Ligne = {}) =>
      poser({
        statut: "confirmee",
        confirmeeAt: new Date("2026-11-10T10:00:00Z"),
        protegeeJusquAt: new Date("2027-05-01T10:00:00Z"),
        ...o,
      });
    beforeEach(() => avenant("2.13", "2026-11-03T10:00:00Z"));

    it("réservé avant elle : l'équipe est alertée, rien n'est proposé ni modifié", async () => {
      confirmee();
      expect(await proposer()).toBe(0);
      expect(bd.alertes).toMatchObject([
        {
          code: "apporteur_rdv_tardif",
          cibleId: "p1",
          jobId: "apporteur-rdv-tardif-p1-calendly-e1",
        },
      ]);
      expect(bd.propositions).toHaveLength(0);
      expect(bd.presentations[0]).toMatchObject({ statut: "confirmee" });
    });

    it.each<[string, () => void]>([
      [
        "réservé après la confirmation",
        () => confirmee({ confirmeeAt: new Date("2026-11-05T09:00:00Z") }),
      ],
      [
        "protection déjà aussi longue",
        () => confirmee({ protegeeJusquAt: new Date("2027-05-05T10:00:00Z") }),
      ],
      [
        "autre personne",
        () => confirmee({ personneEmailHash: "h:x", personneEmail: "enc:x@y.fr" }),
      ],
      ["sans avenant", () => (confirmee(), (bd.avenants.length = 0))],
    ])("%s : aucune alerte", async (_nom, semer) => {
      semer();
      await proposer();
      expect(bd.alertes).toHaveLength(0);
    });

    it("rencontre saisie après la confirmation mais tenue avant : alerte ; à venir : aucune", async () => {
      confirmee();
      const rencontre = (id: string, debutPrevu: string) =>
        bd.rencontres.push({
          id,
          statut: "terminee",
          createdAt: new Date("2026-11-20T10:00:00Z"),
          debutPrevu: new Date(debutPrevu),
          calendlyEventId: null,
          client: null,
          participants: [{ emailHash: "h:dirigeant@acme-industrie.fr" }],
        });
      rencontre("r1", "2026-11-25T10:00:00Z");
      rencontre("r2", "2026-11-06T10:00:00Z");
      await proposerPourRendezVous({ rencontreId: "r1" });
      expect(bd.alertes).toHaveLength(0);
      await proposerPourRendezVous({ rencontreId: "r2" });
      expect(bd.alertes).toMatchObject([{ jobId: "apporteur-rdv-tardif-p1-rencontre-r2" }]);
    });
  });
});
