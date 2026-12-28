/**
 * « Mes échanges » contre un vrai PostgreSQL, à DEUX apporteurs : chacun ne lit que ses lignes.
 *
 *     pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/echanges-deux-apporteurs-postgres.spec.ts
 */
// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  const base = u.pathname.slice(1);
  if (
    !["localhost", "127.0.0.1", "postgres"].includes(u.hostname) ||
    !(/test/i.test(base) || base === "axion_ia_ci")
  )
    throw new Error("REFUS : ce test écrit des lignes, base jetable seulement.");
  if (!process.env["PII_ENCRYPTION_KEY"]) process.env["PII_ENCRYPTION_KEY"] = "a1".repeat(32);
});
vi.mock("server-only", () => ({}));

import { prisma } from "@/lib/prisma";
import { lireEchanges } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/annuaire/echanges";

const ids: string[] = [];

async function semer(nom: string): Promise<{ id: string; presentation: string }> {
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: "Test",
      nom,
      email: `echanges-${randomUUID()}@example.test`,
      emailHash: (randomUUID() + randomUUID()).replace(/-/g, ""),
      statut: "signe",
      signeParApporteurAt: new Date(),
      signeParSocieteAt: new Date(),
      signatureApporteur: { version: "2.6", nom },
    },
    select: { id: true },
  });
  ids.push(a.id);
  const p = await prisma.presentationEntreprise.create({
    data: {
      apporteurId: a.id,
      siren: String(Math.floor(Math.random() * 1e9)).padStart(9, "0"),
      denomination: `SOCIETE FICTIVE ${nom}`,
      statut: "reservee",
      personneEmail: "Essai",
      personneNom: "Essai",
      recueAt: new Date(),
    },
    select: { id: true },
  });
  await prisma.presentationComplement.create({
    data: { presentationId: p.id, apporteurId: a.id, type: "ville" },
  });
  return { id: a.id, presentation: p.id };
}

let a = { id: "", presentation: "" };
let b = { id: "", presentation: "" };

beforeAll(async () => {
  a = await semer("A");
  b = await semer("B");
  // Une ligne de A posée sur la présentation de B : son nom ne doit pas sortir chez A.
  await prisma.presentationComplement.create({
    data: { presentationId: b.presentation, apporteurId: a.id, type: "code_postal" },
  });
});

afterAll(async () => {
  await prisma.presentationComplement.deleteMany({ where: { apporteurId: { in: ids } } });
  await prisma.presentationEntreprise.deleteMany({ where: { apporteurId: { in: ids } } });
  await prisma.apporteurReseau.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe("mes échanges : deux apporteurs", () => {
  it("chacun ne voit que sa déclaration et son information", async () => {
    for (const [moi, mien, autre] of [
      [a, "SOCIETE FICTIVE A", "SOCIETE FICTIVE B"],
      [b, "SOCIETE FICTIVE B", "SOCIETE FICTIVE A"],
    ] as const) {
      const lu = await lireEchanges(moi.id);
      expect(lu.map((e) => e.genre).sort()).toEqual(["declarations", "informations"]);
      expect(lu.every((e) => e.entreprise === mien)).toBe(true);
      expect(JSON.stringify(lu)).not.toContain(autre);
    }
  }, 30_000);
});
