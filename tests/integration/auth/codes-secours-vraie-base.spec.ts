/**
 * Codes de secours : usage unique contre une VRAIE base.
 *
 * Doit ROUGIR si `usedAt: null` sort de la condition de l'écriture, ou si le
 * nombre de lignes touchées n'est plus contrôlé : le même code, présenté deux
 * fois ou en parallèle, ne doit ouvrir qu'une seule connexion.
 *
 * Sans `DATABASE_URL`, ce fichier ÉCHOUE — il ne se saute pas.
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";
import {
  connecterParCodeSecours,
  empreinteCodeSecours,
  genererCodesSecours,
  remplacerCodesSecours,
} from "../../../src/lib/auth-codes-secours";

const db = new PrismaClient();
const compteId = randomUUID();
let codes: string[] = [];

beforeAll(async () => {
  process.env["AUTH_SECRET"] ??= "secret de test des codes de secours 0123456789";
  await db.adminUser.create({
    data: {
      id: compteId,
      email: `secours-${compteId}@example.com`,
      name: "Essai codes de secours",
      passwordHash: "x",
      role: "admin",
      status: "active",
    },
  });
  codes = genererCodesSecours();
  await remplacerCodesSecours(db, compteId, codes, new Date());
});

afterAll(async () => {
  // Données d'essai : marquées utilisées, la base de test jetable porte le reste.
  await db.$disconnect();
});

describe("code de secours à usage unique (vraie base)", () => {
  it("les empreintes sont écrites, jamais les codes", async () => {
    const lignes = await db.adminCodeSecours.findMany({ where: { adminUserId: compteId } });
    expect(lignes).toHaveLength(10);
    const clairs = new Set(codes);
    for (const l of lignes) expect(clairs.has(l.codeHash)).toBe(false);
    expect(lignes.map((l) => l.codeHash)).toContain(empreinteCodeSecours(compteId, codes[0]!));
  });

  it("le même code, deux fois de suite : une seule connexion", async () => {
    const code = codes[1]!;
    expect(await connecterParCodeSecours(db, compteId, code, "203.0.113.9")).toBe(true);
    expect(await connecterParCodeSecours(db, compteId, code, "203.0.113.9")).toBe(false);
  });

  it("le même code en PARALLÈLE : un seul gagnant", async () => {
    const code = codes[2]!;
    const resultats = await Promise.all(
      Array.from({ length: 8 }, () => connecterParCodeSecours(db, compteId, code, "203.0.113.9")),
    );
    expect(resultats.filter(Boolean)).toHaveLength(1);
    const ligne = await db.adminCodeSecours.findFirst({
      where: { adminUserId: compteId, codeHash: empreinteCodeSecours(compteId, code) },
    });
    expect(ligne?.usedAt).not.toBeNull();
  });

  it("un code d'un autre compte ne sert pas", async () => {
    expect(await connecterParCodeSecours(db, randomUUID(), codes[3]!, "203.0.113.9")).toBe(false);
  });

  it("table absente : refus, sans exception", async () => {
    const casse = {
      $transaction: async () => {
        throw Object.assign(new Error("table absente"), { code: "P2021" });
      },
    };
    expect(await connecterParCodeSecours(casse as never, compteId, codes[4]!, "203.0.113.9")).toBe(
      false,
    );
  });
});
