/**
 * Entreprise en attente SANS ligne de réservation, contre un VRAI Postgres et à DEUX apporteurs signés en 2.6 : l'un a
 * un avenant 2.13 en vigueur, l'autre non. Une réservation Calendly confirmée arrive pour chacune.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm test:integration tests/integration/apporteurs/reservation-sans-ligne-postgres.spec.ts
 *
 * Aucun e-mail (`envoyer` et les alertes sont remplacés). Sans base jetable, le test se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/envois", async (orig) => ({
  ...(await orig<object>()),
  envoyer: vi.fn(async () => "envoye"),
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: vi.fn(async () => true),
}));

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url || process.env["NODE_ENV"] === "production") return false;
  try {
    const u = new URL(url);
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(u.pathname) || u.pathname === "/axion_ia_ci")
    );
  } catch {
    return false;
  }
})();

const JOUR = 86_400_000;
const PRISE = new Date();
const dans = (n: number) => new Date(PRISE.getTime() + n * JOUR);

describe.skipIf(!jetable)("réservation d'une entreprise sans ligne, sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let proposer: typeof import("@/features/apporteurs-reseau/rapprochement-rendez-vous").proposerPourRendezVous;
  let regles: typeof import("@/features/apporteurs-reseau/regles");
  let pii: typeof import("@/lib/pii-crypto");
  let empreinte: (e: string) => string | null;
  const apporteurs: string[] = [];
  const presentations: string[] = [];
  const evenements: string[] = [];

  beforeAll(async () => {
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    ({ prisma } = await import("@/lib/prisma"));
    pii = await import("@/lib/pii-crypto");
    regles = await import("@/features/apporteurs-reseau/regles");
    ({ hashEmailForLookup: empreinte } = await import("@/lib/security/email-hash"));
    ({ proposerPourRendezVous: proposer } =
      await import("@/features/apporteurs-reseau/rapprochement-rendez-vous"));
  });

  afterAll(async () => {
    if (!prisma) return;
    const presentationId = { in: presentations };
    await prisma.propositionRendezVousPresentation.deleteMany({ where: { presentationId } });
    await prisma.presentationReservation.deleteMany({ where: { presentationId } });
    await prisma.presentationEntreprise.deleteMany({ where: { id: presentationId } });
    await prisma.calendlyEvent.deleteMany({ where: { id: { in: evenements } } });
    await prisma.apporteurAvenant.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.$disconnect();
    vi.unstubAllEnvs();
  });

  async function dossier(siren: string, avecAvenant: boolean) {
    const court = randomUUID().slice(0, 8);
    const personne = `direction@societe-${court}.example`;
    const courriel = `apporteur-${court}@reseau-${court}.example`;
    const a = await prisma.apporteurReseau.create({
      data: {
        prenom: pii.encryptPii("Test")!,
        nom: pii.encryptPii("Essai")!,
        email: pii.encryptPii(courriel)!,
        emailHash: empreinte(courriel)!,
        statut: "signe",
        signeParSocieteAt: dans(-200),
        signatureApporteur: { version: "2.6", nom: "Test Essai" },
      },
      select: { id: true },
    });
    apporteurs.push(a.id);
    if (avecAvenant)
      await prisma.apporteurAvenant.create({
        data: {
          apporteurId: a.id,
          numero: 1,
          versionCible: "2.13",
          versionDepart: "2.6",
          texteAvenant: "essai",
          texteAvenantSha256: "a".repeat(64),
          texteContratSha256: "b".repeat(64),
          statut: "enregistre",
          enregistreAt: dans(-5),
        },
      });
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId: a.id,
        siren,
        statut: "reservee",
        denomination: "Entreprise fictive",
        personneNom: pii.encryptPii("Personne")!,
        personneEmail: pii.encryptPii(personne)!,
        personneEmailHash: empreinte(personne)!,
        recueAt: dans(-26),
        contactEnvoyeAt: dans(-25),
      },
      select: { id: true },
    });
    presentations.push(p.id);
    const ev = await prisma.calendlyEvent.create({
      data: {
        eventTypeName: "Essai",
        eventTypeSlug: "essai",
        startTime: dans(20),
        enrichedAt: PRISE,
        rawPayload: {
          _refreshedAt: PRISE.toISOString(),
          invitee: { email: personne, created_at: PRISE.toISOString(), questions_and_answers: [] },
        },
      },
      select: { id: true },
    });
    evenements.push(ev.id);
    return { presentation: p.id, evenement: ev.id };
  }

  it("avec l'avenant : six mois depuis la réservation ; sans lui : rien ne change", async () => {
    const a = await dossier("601000041", true);
    const b = await dossier("601000058", false);
    // Deux arrivées simultanées du même rendez-vous (site et worker) : une seule validation.
    await Promise.all([
      proposer({ calendlyEventId: a.evenement }),
      proposer({ calendlyEventId: a.evenement }),
    ]);
    expect(await proposer({ calendlyEventId: b.evenement })).toBe(0);

    const lire = (id: string) =>
      prisma.presentationEntreprise.findUniqueOrThrow({
        where: { id },
        select: {
          statut: true,
          confirmeeAt: true,
          confirmationTacite: true,
          protegeeJusquAt: true,
        },
      });
    expect(await lire(a.presentation)).toEqual({
      statut: "confirmee",
      confirmeeAt: PRISE,
      confirmationTacite: false,
      protegeeJusquAt: regles.ajouterMois(PRISE, 6),
    });
    const lignes = await prisma.presentationReservation.findMany({
      where: { presentationId: { in: [a.presentation, b.presentation] } },
    });
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({
      presentationId: a.presentation,
      regle: "reservation",
      rendezVousPrisAt: PRISE,
      validationSource: "calendly",
      valideeParId: "systeme:reservation",
      echueAt: null,
    });
    expect(await lire(b.presentation)).toMatchObject({ statut: "reservee", protegeeJusquAt: null });
    expect(
      await prisma.activityLog.count({
        where: { targetId: a.presentation, action: "presentation.validee_par_rendez_vous" },
      }),
    ).toBe(1);
  });
});
