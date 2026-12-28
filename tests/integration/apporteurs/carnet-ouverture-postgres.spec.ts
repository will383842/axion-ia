// @vitest-environment node
/** Pour qui le carnet s'ouvre, sur un vrai PostgreSQL jetable. Données inventées. */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { carnetOuvertPour } from "@/features/apporteurs-reseau/carnet/ouverture";
import { prisma } from "@/lib/prisma";

const ids: Record<string, string> = {};
beforeAll(async () => {
  if (!/localhost|127\.0\.0\.1/.test(process.env["DATABASE_URL"] ?? "")) throw new Error("REFUS");
  vi.stubEnv("APPORTEUR_CARNET_ENABLED", "true");
  for (const v of ["2.6", "2.11", "2.12", "2.13", "illisible"])
    ids[v] = (
      await prisma.apporteurReseau.create({
        data: {
          prenom: "x",
          nom: "x",
          email: "x",
          emailHash: randomUUID(),
          statut: "signe",
          signatureApporteur: v === "illisible" ? {} : { version: v },
        },
        select: { id: true },
      })
    ).id;
});
afterAll(async () => {
  await prisma.apporteurReseau.deleteMany({ where: { id: { in: Object.values(ids) } } });
  vi.unstubAllEnvs();
});

it.each([
  ["2.6", false],
  ["2.11", false],
  ["2.12", false],
  ["2.13", true],
  ["illisible", false],
])("version %s : %s", async (v, attendu) => {
  expect(await carnetOuvertPour(ids[v]!)).toBe(attendu);
});

it("éteint : fermé, même en 2.13", async () => {
  vi.stubEnv("APPORTEUR_CARNET_ENABLED", "");
  expect(await carnetOuvertPour(ids["2.13"]!)).toBe(false);
  vi.stubEnv("APPORTEUR_CARNET_ENABLED", "true");
});
