/**
 * Lot 3-A contre un vrai Postgres : les montants des cartes « Factures et relevés » sont ceux des totaux
 * figés, et chaque apporteur ne lit que les siens. Montants inventés.
 *
 * Les pièces figées sont en ajout seul : les lignes restent dans la base jetable ; numéros tirés au hasard.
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

import { prisma } from "@/lib/prisma";
import { lireMontantsPieces } from "@/features/apporteurs-reseau/design-v10/montants-pieces";

const numero = () => `AXI-APP-2099-${randomInt(1_000_000, 9_999_999)}`;
const ids: string[] = [];

async function semer() {
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: "essai",
      nom: "essai",
      email: `essai-${randomUUID()}`,
      emailHash: randomUUID().replaceAll("-", "").padEnd(64, "0"),
      statut: "signe",
    },
    select: { id: true },
  });
  ids.push(a.id);
  const F = numero();
  const A = numero();
  const ligne = (o: { montantCents: number; avoirNumero?: string; statut: "due" | "reprise" }) =>
    prisma.commissionApporteur.create({
      data: {
        apporteurId: a.id,
        factureId: randomUUID(),
        activite: "formation",
        factureHtCents: 0,
        autofactureNumero: F,
        ...o,
      },
      select: { id: true },
    });
  await ligne({ montantCents: 50_000, statut: "due" });
  await ligne({ montantCents: -20_000, statut: "reprise", avoirNumero: A });
  for (const [n, genre, totalHtCents] of [
    [F, "facture", 50_000],
    [A, "avoir", 20_000],
  ] as const)
    await prisma.pieceAutofactureApporteur.create({
      data: {
        numero: n,
        apporteurId: a.id,
        genre,
        regimeTva: "franchise_293b",
        totalHtCents,
        emiseAt: new Date(),
        origine: "emission",
      },
    });
  return {
    id: a.id,
    F,
    pieces: [
      { numero: F, genre: "facture" as const, le: new Date() },
      { numero: A, genre: "avoir" as const, le: null },
    ],
  };
}

let un: Awaited<ReturnType<typeof semer>>;
let deux: Awaited<ReturnType<typeof semer>>;

beforeAll(async () => {
  un = await semer();
  deux = await semer();
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("montants des pièces, contre la base", () => {
  const attendu = { genre: "facture", htCents: 50_000, avoirsHtCents: 20_000, netHtCents: 30_000 };

  it("net identique avant et après le virement", async () => {
    expect((await lireMontantsPieces(un.id, un.pieces)).get(un.F)).toEqual(attendu);
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: un.id },
      data: { verseeAt: new Date() },
    });
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: un.id, statut: "due" },
      data: { statut: "versee" },
    });
    expect((await lireMontantsPieces(un.id, un.pieces)).get(un.F)).toEqual(attendu);
  });

  it("deux apporteurs : aucun montant de l'un pour l'autre", async () => {
    expect((await lireMontantsPieces(deux.id, un.pieces)).size).toBe(0);
    expect((await lireMontantsPieces(un.id, deux.pieces)).size).toBe(0);
    expect((await lireMontantsPieces(deux.id, deux.pieces)).get(deux.F)).toEqual(attendu);
  });
});
