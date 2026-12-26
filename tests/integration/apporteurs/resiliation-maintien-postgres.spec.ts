/**
 * Fin de contrat contre un VRAI Postgres, à DEUX apporteurs : réservations et attributions maintenues jusqu'à leur
 * terme pour l'un (contrat 2.11, la Société résilie avec préavis), terminées pour l'autre (il résilie lui-même).
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm test:integration tests/integration/apporteurs/resiliation-maintien-postgres.spec.ts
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
vi.mock("@/lib/equipe/revalider-distant", () => ({
  revaliderCheminsDepuisLeWorker: vi.fn(async () => undefined),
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
const MAINT = new Date();
const dans = (n: number) => new Date(MAINT.getTime() + n * JOUR);

describe.skipIf(!jetable)("fin de contrat sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let resiliation: typeof import("@/features/apporteurs-reseau/resiliation");
  let validation: typeof import("@/features/apporteurs-reseau/validation-rendez-vous");
  let pii: typeof import("@/lib/pii-crypto");
  const apporteurs: string[] = [];
  const presentations: string[] = [];

  beforeAll(async () => {
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    ({ prisma } = await import("@/lib/prisma"));
    pii = await import("@/lib/pii-crypto");
    resiliation = await import("@/features/apporteurs-reseau/resiliation");
    validation = await import("@/features/apporteurs-reseau/validation-rendez-vous");
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.presentationReservation.deleteMany({
      where: { presentationId: { in: presentations } },
    });
    await prisma.presentationEntreprise.deleteMany({ where: { id: { in: presentations } } });
    await prisma.apporteurAvenant.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.apporteurResiliation.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.$disconnect();
    vi.unstubAllEnvs();
  });

  async function presenter(
    apporteurId: string,
    siren: string,
    statut: "reservee" | "confirmee",
    recueAt = dans(-20),
  ) {
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId,
        siren,
        statut,
        denomination: "Entreprise fictive",
        personneNom: pii.encryptPii("Personne")!,
        personneEmail: pii.encryptPii("p@example.test")!,
        recueAt,
        ...(statut === "confirmee" ? { confirmeeAt: dans(-10), protegeeJusquAt: dans(170) } : {}),
      },
      select: { id: true },
    });
    presentations.push(p.id);
    if (statut === "reservee")
      await prisma.presentationReservation.create({
        data: { presentationId: p.id, regle: "reservation", reserveeJusquAt: dans(40) },
      });
    return p.id;
  }

  async function dossier(
    initiative: "societe" | "apporteur",
    sirens: [string, string],
    version = "2.11",
  ) {
    const a = await prisma.apporteurReseau.create({
      data: {
        prenom: pii.encryptPii("Test")!,
        nom: pii.encryptPii("Essai")!,
        email: pii.encryptPii(`${randomUUID()}@example.test`)!,
        emailHash: randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
        statut: "signe",
        signeParSocieteAt: dans(-200),
        signatureApporteur: { version, nom: "Test Essai" },
      },
      select: { id: true },
    });
    apporteurs.push(a.id);
    await prisma.apporteurResiliation.create({
      data: {
        apporteurId: a.id,
        initiative,
        fondement: "11.1",
        notifieeLe: dans(-32),
        effetLe: dans(-1),
        parId: "essai",
      },
    });
    return {
      id: a.id,
      reservee: await presenter(a.id, sirens[0], "reservee"),
      confirmee: await presenter(a.id, sirens[1], "confirmee"),
    };
  }

  it("chacun sa règle : maintenues pour l'un, terminées pour l'autre ; un rendez-vous réservé après la fin", async () => {
    const a = await dossier("societe", ["601000009", "601000017"]);
    const b = await dossier("apporteur", ["601000025", "601000033"]);
    await resiliation.executerResiliationsEchues(MAINT);

    const lire = (id: string) =>
      prisma.presentationEntreprise.findUniqueOrThrow({
        where: { id },
        select: { statut: true, confirmeeAt: true, protegeeJusquAt: true },
      });
    const statutDe = async (id: string) =>
      (await prisma.apporteurReseau.findUniqueOrThrow({ where: { id }, select: { statut: true } }))
        .statut;
    expect([await statutDe(a.id), await statutDe(b.id)]).toEqual(["resilie", "resilie"]);
    expect(await lire(a.reservee)).toMatchObject({ statut: "reservee" });
    expect(await lire(a.confirmee)).toMatchObject({
      statut: "confirmee",
      protegeeJusquAt: dans(170),
    });
    expect(await lire(b.reservee)).toMatchObject({ statut: "terminee" });
    expect(await lire(b.confirmee)).toMatchObject({
      statut: "terminee",
      protegeeJusquAt: dans(-1),
    });

    // Réservé aujourd'hui, donc après la fin du contrat, et pendant les 60 jours.
    const saisir = (presentationId: string) =>
      validation.validerParRendezVous(
        {
          presentationId,
          rendezVousCle: null,
          prisAt: MAINT,
          tenuAt: MAINT,
          source: "saisie",
          motif: "essai",
          acteurId: "systeme:essai",
        },
        MAINT,
      );
    expect(await saisir(a.reservee)).toMatchObject({ ok: true });
    expect(await lire(a.reservee)).toMatchObject({ statut: "confirmee", confirmeeAt: MAINT });
    expect(await saisir(b.reservee)).toMatchObject({ ok: false });
    expect(await lire(b.reservee)).toMatchObject({ statut: "terminee", confirmeeAt: null });
  });

  it("avenant décliné : l'engagement notifié avant la résiliation vaut pour l'un, pas pour l'autre, prévenu après", async () => {
    const a = await dossier("societe", ["601000041", "601000058"], "2.9");
    const b = await dossier("societe", ["601000066", "601000074"], "2.9");
    for (const [apporteurId, proposeAt] of [
      [a.id, dans(-40)],
      [b.id, dans(-10)],
    ] as const)
      await prisma.apporteurAvenant.create({
        data: {
          apporteurId,
          numero: 2,
          versionCible: "2.11",
          versionDepart: "2.9",
          texteAvenant: "essai",
          texteAvenantSha256: "a".repeat(64),
          texteContratSha256: "b".repeat(64),
          statut: "decline",
          proposeAt,
        },
      });
    // Reçue après la fin du contrat (dans(-1)), avant le passage : jamais maintenue.
    const tardive = await presenter(a.id, "601000082", "reservee", dans(-0.5));
    await resiliation.executerResiliationsEchues(MAINT);

    const statut = async (id: string) =>
      (
        await prisma.presentationEntreprise.findUniqueOrThrow({
          where: { id },
          select: { statut: true },
        })
      ).statut;
    expect([await statut(a.reservee), await statut(a.confirmee)]).toEqual([
      "reservee",
      "confirmee",
    ]);
    expect(await statut(tardive)).toBe("terminee");
    expect([await statut(b.reservee), await statut(b.confirmee)]).toEqual(["terminee", "terminee"]);
  });
});
