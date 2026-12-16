/* eslint-disable @typescript-eslint/no-explicit-any */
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
  ecritures: 0,
  lecturesPresentations: 0,
  colonneAbsente: false,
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
      findMany: async ({ where }: { where: Record<string, any> }) => {
        if ("codeReservation" in where) {
          if (bd.colonneAbsente) throw Object.assign(new Error("absente"), { code: "P2022" });
          return bd.presentations.filter(
            (p) => where.id.in.includes(p.id as string) && p.codeReservation != null,
          );
        }
        return bd.presentations.filter(
          (p) =>
            where.id.in.includes(p.id as string) &&
            p.statut === where.statut &&
            (p.recueAt as Date).getTime() <= where.recueAt.lte.getTime(),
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
    },
    clientContactAdresse: {
      findMany: async ({ where }: { where: { emailHash: { in: string[] } } }) =>
        bd.adresses.filter((a) => where.emailHash.in.includes(a.emailHash as string)),
    },
    propositionRendezVousPresentation: {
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

import { proposerPourRendezVous } from "../rapprochement-rendez-vous";

const SIRET_A = "73282932000074";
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

beforeEach(() => {
  for (const k of Object.keys(bd) as (keyof typeof bd)[])
    if (Array.isArray(bd[k])) (bd[k] as unknown[]).length = 0;
  bd.ecritures = 0;
  bd.colonneAbsente = false;
  vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
  vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "true");
});

function avecTerm(e: string, term: string, email = "autre@autre-societe.fr") {
  evenement(e, email);
  const inv = (bd.evenements.find((x) => x.id === e)!.rawPayload as any).invitee;
  inv.tracking = { utm_term: term };
}

describe("motif lien_declaration", () => {
  it("le lien rattache le rendez-vous à la déclaration, même sans rapport d'adresse, SANS rien valider", async () => {
    presentation("p1", { codeReservation: "k3m9p2qz" });
    avecTerm("e1", "decl-k3m9p2qz");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
    expect(bd.propositions[0]).toMatchObject({ presentationId: "p1", motif: "lien_declaration" });
    expect(bd.reservations[0]!.valideeAt).toBeNull();
    expect(bd.propositions[0]!["retenueAt"]).toBeUndefined();
  });

  it("fiche client d'un autre SIREN : aucun rattachement", async () => {
    presentation("p1", { codeReservation: "k3m9p2qz" });
    // MÊME domaine que la déclaration : seul le SIREN différent doit empêcher le rapprochement.
    avecTerm("e1", "decl-k3m9p2qz", "autre@acme-industrie.fr");
    bd.evenements.find((x) => x.id === "e1")!.rencontre = {
      client: { siren: "552100554", siret: null },
    };
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
    expect(bd.propositions).toHaveLength(0);
  });

  it("même SIREN avec un autre SIRET (veto memePerimetre) => 0 proposition", async () => {
    presentation("p1", { codeReservation: "k3m9p2qz" });
    avecTerm("e1", "decl-k3m9p2qz", "dirigeant@acme-industrie.fr");
    bd.evenements.find((x) => x.id === "e1")!.rencontre = {
      client: { siren: "732829320", siret: "73282932000082" },
    };
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
    expect(bd.propositions).toHaveLength(0);
  });

  it("le code se lit sans tenir compte de la casse", async () => {
    presentation("p1", { codeReservation: "k3m9p2qz" });
    avecTerm("e1", "DECL-K3M9P2QZ");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
    expect(bd.propositions[0]).toMatchObject({ motif: "lien_declaration" });
  });

  it("le lien ne rattache pas au-delà de la règle : saisie après la prise du rendez-vous, rien", async () => {
    presentation("p1", { codeReservation: "k3m9p2qz", recueAt: new Date("2026-11-06T10:00:00Z") });
    avecTerm("e1", "decl-k3m9p2qz");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
  });

  it("un code d'une autre déclaration ne rattache pas celle-ci", async () => {
    presentation("p1", { codeReservation: "aaaaaaaa" });
    avecTerm("e1", "decl-k3m9p2qz");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
  });

  it("interrupteur éteint : le lien est ignoré (comportement actuel)", async () => {
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "TRUE");
    presentation("p1", { codeReservation: "k3m9p2qz" });
    avecTerm("e1", "decl-k3m9p2qz");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(0);
  });

  it("colonne absente (P2022) : tolérée, le rapprochement retombe sur les motifs d'avant", async () => {
    bd.colonneAbsente = true;
    presentation("p1", { codeReservation: "k3m9p2qz" });
    avecTerm("e1", "decl-k3m9p2qz", "dirigeant@acme-industrie.fr");
    expect(await proposerPourRendezVous({ calendlyEventId: "e1" })).toBe(1);
    expect(bd.propositions[0]).toMatchObject({ motif: "email_exact" });
  });
});
