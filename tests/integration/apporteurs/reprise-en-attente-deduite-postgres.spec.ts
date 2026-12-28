/**
 * Versement mensuel : une reprise en attente est DÉDUITE du virement d'une autofacture déjà émise,
 * une seule fois. Données FICTIVES, montants inventés.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/reprise-en-attente-deduite-postgres.spec.ts
 *
 * Les pièces figées sont en ajout seul : les lignes restent dans la base jetable.
 */
// @vitest-environment node
import { randomInt, randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** GARDE : ce test écrit des lignes, sur une base locale jetable seulement. */
vi.hoisted(() => {
  const u = new URL(process.env["DATABASE_URL"] ?? "absent:");
  const base = u.pathname.replace(/^\//, "");
  if (
    !["localhost", "127.0.0.1", "postgres"].includes(u.hostname) ||
    !(/test/i.test(base) || base === "axion_ia_ci")
  )
    throw new Error("REFUS : ce test exige une base locale jetable.");
});
vi.mock("server-only", () => ({}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Essai" }),
}));
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: async () => ({ buffer: Buffer.from("pdf") }),
  storeAndSignPdf: async () => "https://signe.invalid",
}));
vi.mock("@/server/qualiopi/documents/templates/autofacture-honoraires", () => ({
  AutofactureHonorairesPdf: () => null,
}));
vi.mock("@/lib/r2-storage", async (original) => ({
  ...(await original<typeof import("@/lib/r2-storage")>()),
  isR2Configured: () => true,
  uploadToR2: vi.fn(async () => ({ key: "k", etag: null, sizeBytes: 1 })),
  deleteFromR2: vi.fn(async () => undefined),
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/annuaire")>()),
  lireEntrepriseParSiren: async () => ({ ok: true, entreprise: { active: true } }),
}));
vi.mock("@/server/queue/queues", async (original) => ({
  ...(await original<typeof import("@/server/queue/queues")>()),
  enqueueEmail: async () => ({ enqueued: true }),
}));

import { prisma } from "@/lib/prisma";
import { encryptPii } from "@/lib/pii-crypto";
import {
  facturerCommissionsDues,
  imputerReprisesSurPiecesEmises,
  lireVirementsAFaire,
  marquerVerse,
} from "@/features/apporteurs-reseau/facturation";

const numeroPiece = () => `AXI-APP-2099-${randomInt(1_000_000, 9_999_999)}`;

async function apporteur(): Promise<string> {
  const id = randomUUID();
  await prisma.apporteurReseau.create({
    data: {
      id,
      prenom: encryptPii("Alex"),
      nom: encryptPii("Essai"),
      email: encryptPii(`${id}@exemple.invalid`),
      emailHash: id,
      statut: "signe",
      signeParSocieteAt: new Date("2026-01-02T10:00:00Z"),
      signatureApporteur: { version: "2.13", signature: "essai" },
      adresse: encryptPii("1 rue de l'Essai, 75000 Paris"),
      siren: "732829320",
      regimeTva: "franchise_293b",
    },
  });
  return id;
}

async function piece(apporteurId: string, numero: string, totalHtCents: number) {
  await prisma.pieceAutofactureApporteur.create({
    data: {
      numero,
      apporteurId,
      genre: "facture",
      regimeTva: "franchise_293b",
      totalHtCents,
      totalTvaCents: 0,
      totalTtcCents: totalHtCents,
      emiseAt: new Date(Date.now() - 3_600_000),
      origine: "emission",
    },
  });
}

async function ligne(
  apporteurId: string,
  numero: string,
  montantCents: number,
  statut: "due" | "versee",
) {
  const l = await prisma.commissionApporteur.create({
    data: {
      apporteurId,
      factureId: randomUUID(),
      activite: "formation",
      factureHtCents: montantCents,
      montantCents,
      statut,
      autofactureNumero: numero,
      autofactureEmiseAt: new Date(Date.now() - 3_600_000),
      releveMois: "2099-01",
      ...(statut === "versee" ? { verseeAt: new Date(Date.now() - 86_400_000) } : {}),
    },
    select: { id: true },
  });
  return l.id;
}

/** Une autofacture de `du` à virer, et une reprise en attente de `reprise` sur une ligne déjà versée. */
async function cas(du: number, reprise: number) {
  const a = await apporteur();
  const ancienne = numeroPiece();
  const F = numeroPiece();
  await piece(a, ancienne, reprise);
  const origine = await ligne(a, ancienne, reprise, "versee");
  await piece(a, F, du);
  await ligne(a, F, du, "due");
  await prisma.commissionApporteur.create({
    data: {
      apporteurId: a,
      factureId: randomUUID(),
      activite: "reprise",
      palier: `reprise-de:${origine}`,
      factureHtCents: 0,
      montantCents: -reprise,
      statut: "reprise",
    },
  });
  return { a, F };
}

const aVirer = async (numero: string) =>
  (await lireVirementsAFaire()).find((v) => v.numero === numero)?.totalCents ?? null;
const enAttente = async (apporteurId: string) =>
  (
    await prisma.commissionApporteur.findMany({
      where: { apporteurId, statut: "reprise", autofactureNumero: null, verseeAt: null },
    })
  ).reduce((s, l) => s - (l.montantCents ?? 0), 0);
const totalReprises = async (apporteurId: string) =>
  (await prisma.commissionApporteur.findMany({ where: { apporteurId, statut: "reprise" } })).reduce(
    (s, l) => s - (l.montantCents ?? 0),
    0,
  );

beforeAll(() => vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true"));
afterAll(async () => {
  vi.unstubAllEnvs();
  await prisma.$disconnect();
});

describe("reprise en attente déduite du virement", () => {
  it("300 dus, 500 à reprendre : aucun virement, 200 restent à reprendre", async () => {
    const { a, F } = await cas(30_000, 50_000);
    expect(await imputerReprisesSurPiecesEmises(a)).toBe(1);
    expect(await aVirer(F)).toBeNull();
    expect(await enAttente(a)).toBe(20_000);
    expect(await totalReprises(a)).toBe(50_000);
    const lignes = await prisma.commissionApporteur.findMany({ where: { autofactureNumero: F } });
    expect(lignes.every((l) => l.verseeAt !== null)).toBe(true);
    expect(await marquerVerse(a, new Date(), F)).toMatchObject({ ok: false });
    // Jamais deux fois.
    expect(await imputerReprisesSurPiecesEmises(a)).toBe(0);
    expect(await enAttente(a)).toBe(20_000);
    expect(await totalReprises(a)).toBe(50_000);
  });

  it("300 dus, 100 à reprendre : 200 virés, avec son avoir, une seule fois", async () => {
    const { a, F } = await cas(30_000, 10_000);
    expect(await imputerReprisesSurPiecesEmises(a)).toBe(1);
    expect(await imputerReprisesSurPiecesEmises(a)).toBe(0);
    expect(await aVirer(F)).toBe(20_000);
    expect(await enAttente(a)).toBe(0);
    const r = await prisma.commissionApporteur.findFirst({
      where: { apporteurId: a, statut: "reprise" },
    });
    expect(
      await prisma.pieceAutofactureApporteur.findUnique({ where: { numero: r!.avoirNumero! } }),
    ).toMatchObject({ genre: "avoir", totalHtCents: 10_000 });
    expect(await marquerVerse(a, new Date(), F)).toMatchObject({ ok: true, totalCents: 20_000 });
    expect(await totalReprises(a)).toBe(10_000);
  });

  it("« Virement fait » avant le passage : refusé, puis le montant net", async () => {
    const { a, F } = await cas(30_000, 10_000);
    expect(await marquerVerse(a, new Date(), F, { montantAttenduCents: 30_000 })).toEqual({
      ok: false,
      message: "Le montant a changé, rechargez la page.",
    });
    expect(await marquerVerse(a, new Date(), F)).toMatchObject({ ok: true, totalCents: 20_000 });
  });

  it("deux passages en même temps : la reprise n'est déduite qu'une fois", async () => {
    const { a, F } = await cas(30_000, 10_000);
    await Promise.all([imputerReprisesSurPiecesEmises(a), imputerReprisesSurPiecesEmises(a)]);
    expect(await aVirer(F)).toBe(20_000);
    expect(await totalReprises(a)).toBe(10_000);
  });

  it("300 dus, 300 à reprendre : facture soldée, aucun virement", async () => {
    const { a, F } = await cas(30_000, 30_000);
    expect(await marquerVerse(a, new Date(), F, { montantAttenduCents: 30_000 })).toMatchObject({
      ok: false,
    });
    expect(await aVirer(F)).toBeNull();
    expect(await enAttente(a)).toBe(0);
    expect(await marquerVerse(a, new Date(), F)).toMatchObject({ ok: false });
  });

  it("avoir déjà établi plus fort que la facture : aucun virement, l'avoir attend entier", async () => {
    const { a, F } = await cas(10_000, 20_000);
    const avoirNumero = numeroPiece();
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: a, statut: "reprise" },
      data: { avoirNumero },
    });
    expect(await marquerVerse(a, new Date(), F, { montantAttenduCents: 10_000 })).toMatchObject({
      ok: false,
      message: expect.stringContaining("Ne faites pas ce virement"),
    });
    expect(await enAttente(a)).toBe(20_000);
  });

  it("facture reçue de la personne : virée telle quelle, la reprise attend nos factures", async () => {
    const { a, F } = await cas(30_000, 10_000);
    const recue = `AXI-FRA-2099-${randomInt(1_000_000, 9_999_999)}`;
    await ligne(a, recue, 20_000, "due");
    expect(await marquerVerse(a, new Date(), recue, { montantAttenduCents: 20_000 })).toMatchObject(
      { ok: true, totalCents: 20_000 },
    );
    await imputerReprisesSurPiecesEmises(a);
    expect(await aVirer(F)).toBe(20_000);
  });

  it("le passage automatique déduit la reprise sans aucun clic", async () => {
    const { a, F } = await cas(30_000, 10_000);
    await facturerCommissionsDues();
    expect(await aVirer(F)).toBe(20_000);
    expect(await enAttente(a)).toBe(0);
  });

  it("réglage éteint : rien n'est écrit, le virement reste entier", async () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "false");
    try {
      const { a, F } = await cas(30_000, 10_000);
      expect(await imputerReprisesSurPiecesEmises(a)).toBe(0);
      expect(await enAttente(a)).toBe(10_000);
      expect(await marquerVerse(a, new Date(), F)).toMatchObject({ ok: true, totalCents: 30_000 });
      expect(await enAttente(a)).toBe(10_000);
    } finally {
      vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
    }
  });
});
