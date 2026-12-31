/**
 * Les autres émetteurs de pièces à 0 h 30 à Paris le 1er janvier, contre un VRAI Postgres
 * (`pnpm test:integration tests/integration/dates-pieces`) : session, formation, inter,
 * 1-to-1 et avoir de mission formateur.
 *
 * Vraies fonctions d'émission ; seules la configuration, l'identité de l'organisme, la
 * garde de session et le rendu PDF sont simulés (on relève ses données).
 * Lignes de TEST, retirées en `afterAll`. Sans `DATABASE_URL`, ce fichier ÉCHOUE.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";

const h = vi.hoisted(() => ({ pdf: [] as Array<Record<string, unknown>> }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireHabilitation: async () => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }),
  logQualiopiActivity: async () => undefined,
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({
    raisonSociale: "Organisme d'essai",
    nda: "00000000000",
    qualiopi: "",
    siret: "0".repeat(14),
    adresseSiege: "1 rue de l'Essai, 00000 Essai",
    adresseExercice: "1 rue de l'Essai, 00000 Essai",
    email: "essai@example.invalid",
    telephone: "+33000000000",
    site: "https://example.invalid",
  }),
}));
vi.mock("@/server/qualiopi/documents/conformite", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  assertOrganismeComplet: () => undefined,
  assertAcheteurComplet: () => undefined,
  champsIdentiteManquants: () => [],
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: async (cle: string) =>
    cle === "regime_tva"
      ? "assujetti"
      : cle === "taux_tva_standard_percent"
        ? 20
        : cle === "delai_paiement_jours"
          ? 30
          : "",
}));
// L'autofacture appelle son gabarit comme une fonction : il rend ici ses seules données.
vi.mock("@/server/qualiopi/documents/templates/autofacture-honoraires", () => ({
  AutofactureHonorairesPdf: (props: unknown) => ({ props }),
}));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: async (i: {
    element?: { props: { data: Record<string, unknown> } };
    buildElement?: (numero: string) => { props: { data: Record<string, unknown> } };
  }) => {
    h.pdf.push((i.element ?? i.buildElement!("interne")).props.data);
    return { id: null, numero: "interne", pdfUrl: null, hashSha256: "x" };
  },
}));

import { genererFactureParInscriptionAction } from "@/server/actions/qualiopi/factures-inter";
import { genererFactureCoaching } from "@/server/qualiopi/coaching-1to1/facturation-1to1";
import {
  emettreFactureFormationSession,
  genererPdfFactureFormation,
} from "@/server/qualiopi/financements/facture-formation-emission";
import { genererFactureFormation } from "@/server/qualiopi/financements/facturation-service";
import { emettrePieceAvoirMission } from "@/server/qualiopi/remuneration/autofacture-emission";

const db = new PrismaClient();
const marque = randomUUID().slice(0, 8);
/**
 * 0 h 30 à Paris le 1er janvier 2028. Pas 2027 : `emissions-minuit.spec.ts`, joué sur la
 * même base, attend une série 2027 encore vierge.
 */
const NOUVEL_AN = "2027-12-31T23:30:00Z";

let clientId = "";
let formationId = "";
let offreSiteId = "";
let trainerId = "";
const sessions: string[] = [];
const stagiaires: string[] = [];
const contrats: string[] = [];
const factures: string[] = [];

async function creerSession(interEntreprises: boolean): Promise<string> {
  const s = await db.trainingSession.create({
    data: {
      numero: `T-DATES-${marque}-${sessions.length}`,
      titreSession: "Session d'essai",
      formationId,
      clientId,
      dateDebut: new Date("2026-12-10T08:00:00Z"),
      dateFin: new Date("2026-12-10T16:00:00Z"),
      modalite: "presentiel",
      montantHtCents: 10_000,
      nbParticipantsPrevus: 1,
      financementType: "direct",
      interEntreprises,
      statut: "realisee",
    },
  });
  sessions.push(s.id);
  return s.id;
}

/** La pièce écrite, comparée au PDF : année de série, jour d'émission, échéance à 30 jours. */
async function attendreNouvelAn(factureId: string): Promise<void> {
  factures.push(factureId);
  const f = await db.factureFormation.findUniqueOrThrow({ where: { id: factureId } });
  expect(f.numero).toMatch(/^AXI-FACT-2028-/);
  expect(f.emiseAt?.toISOString()).toBe("2027-12-31T23:30:00.000Z");
  expect(f.echeanceAt?.toISOString()).toBe("2028-01-30T23:30:00.000Z");
}

beforeAll(async () => {
  const client = await db.client.create({
    data: {
      numero: `TEST-EMET-${marque}`,
      raisonSociale: "Client d'essai",
      adresse: "2 rue de l'Essai, 00000 Essai",
    },
  });
  clientId = client.id;
  const offre = await db.offreSite.create({
    data: {
      code: `DATES-${marque}`,
      titreFr: "Offre d'essai",
      slug: `dates-${marque}`,
      formatPedagogique: "collectif_1jour",
      publicViseFr: "Essai",
      dureeHeuresMin: 7,
      dureeHeuresMax: 7,
      tarifType: "fixe",
      promessePrincipaleFr: "Essai",
      anglePedagogiqueFr: "Essai",
    },
  });
  offreSiteId = offre.id;
  const formation = await db.formation.create({
    data: {
      numero: `T-FORM-${marque}`,
      titre: "Formation d'essai",
      slug: `dates-${marque}`,
      offreSiteId,
      dureeHeures: 7,
    } as never,
  });
  formationId = formation.id;
  const trainer = await db.trainer.create({
    data: {
      nom: "Essai",
      prenom: "Formateur",
      email: `formateur-${marque}@example.invalid`,
      statut: "sous_traitant",
      siret: "1".repeat(14),
      adresseProfessionnelle: "3 rue de l'Essai, 00000 Essai",
    },
  });
  trainerId = trainer.id;
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await db.trainerFeeLine.deleteMany({ where: { trainerId } });
  await db.trainerStatement.deleteMany({ where: { trainerId, avoirDeId: { not: null } } });
  await db.trainerStatement.deleteMany({ where: { trainerId } });
  await db.trainer.delete({ where: { id: trainerId } });
  await db.factureFormation.deleteMany({ where: { id: { in: factures } } });
  await db.coachingContract.deleteMany({ where: { id: { in: contrats } } });
  await db.enrollment.deleteMany({ where: { sessionId: { in: sessions } } });
  await db.trainee.deleteMany({ where: { id: { in: stagiaires } } });
  await db.trainingSession.deleteMany({ where: { id: { in: sessions } } });
  await db.formation.delete({ where: { id: formationId } });
  await db.offreSite.delete({ where: { id: offreSiteId } });
  await db.client.delete({ where: { id: clientId } });
  await db.$disconnect();
});

const a = (iso: string): void => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
};

function attendrePdf(): void {
  const pdf = h.pdf.at(-1)!;
  expect(pdf["dateEmission"]).toBe("01/01/2028");
  expect(pdf["dateEcheance"]).toBe("31/01/2028");
}

describe("les émetteurs à 0 h 30 le 1er janvier", () => {
  it("facture de session", async () => {
    const sessionId = await creerSession(false);
    a(NOUVEL_AN);
    const issue = await emettreFactureFormationSession({
      sessionId,
      destinataire: "entreprise",
      ventilation: "forfait",
    });
    if (!("data" in issue)) throw new Error(JSON.stringify(issue));
    await attendreNouvelAn(issue.data.factureId);
    // L'émission de session ne rend pas le PDF : l'action le demande juste après.
    await genererPdfFactureFormation(issue.data.factureId);
    attendrePdf();
  });

  it("facture de formation", async () => {
    const sessionId = await creerSession(false);
    a(NOUVEL_AN);
    const f = await genererFactureFormation({
      sessionId,
      destinataire: "entreprise",
      ventilation: "forfait",
    });
    await attendreNouvelAn(f.factureId);
    attendrePdf();
  });

  it("facture inter, par inscription", async () => {
    const sessionId = await creerSession(true);
    const stagiaire = await db.trainee.create({
      data: { nom: "Essai", prenom: "Stagiaire", email: `stagiaire-${marque}@example.invalid` },
    });
    stagiaires.push(stagiaire.id);
    const inscription = await db.enrollment.create({
      data: {
        sessionId,
        traineeId: stagiaire.id,
        clientId,
        financementType: "direct",
        montantHtCents: 10_000,
      },
    });
    a(NOUVEL_AN);
    const issue = await genererFactureParInscriptionAction({ enrollmentId: inscription.id });
    if (!("data" in issue)) throw new Error(JSON.stringify(issue));
    await attendreNouvelAn(issue.data.id);
  });

  it("facture de coaching 1-to-1", async () => {
    const contrat = await db.coachingContract.create({
      data: {
        numero: `T-COACH-${marque}`,
        interventionSlug: "essai",
        montantHtCents: 10_000,
        clientId,
      } as never,
    });
    contrats.push(contrat.id);
    a(NOUVEL_AN);
    const f = await genererFactureCoaching(contrat.id);
    await attendreNouvelAn(f.factureId);
    attendrePdf();
  });

  it("avoir de mission formateur : série 2028, datée du 01/01, contestation au 09/01", async () => {
    const commun = { trainerId, origine: "passage_mission", tvaRegime: "franchise_293b" } as const;
    const initiale = await db.trainerStatement.create({
      data: {
        ...commun,
        periodeYear: 2026,
        periodeMonth: 11,
        totalHtCents: 10_000,
        totalTtcCents: 10_000,
        numeroFacture: `AXI-AF-ESSAI-${marque}`,
        dateFacture: new Date("2026-11-30T12:00:00Z"),
      },
    });
    const avoir = await db.trainerStatement.create({
      data: {
        ...commun,
        periodeYear: 2026,
        periodeMonth: 12,
        totalHtCents: -10_000,
        totalTtcCents: -10_000,
        avoirDeId: initiale.id,
      },
    });
    const sessionId = await creerSession(false);
    await db.trainerFeeLine.create({
      data: {
        sessionId,
        trainerId,
        statementId: avoir.id,
        objet: "animation",
        prestationType: "formation_collective",
        model: "forfait_prestation",
        nature: "honoraire_du",
        statut: "valide",
        montantHtCents: -10_000,
        periodeYear: 2026,
        periodeMonth: 12,
        origine: "passage_mission",
      },
    });
    a(NOUVEL_AN);
    const piece = await emettrePieceAvoirMission(avoir.id);
    expect(piece?.numero).toMatch(/2028/);
    const pdf = h.pdf.at(-1)!;
    expect(pdf["dateEmission"]).toBe("01/01/2028");
    expect(pdf["contestationAvant"]).toBe("09/01/2028");
  });
});
