/**
 * Devis émis autour de minuit, contre un VRAI Postgres
 * (`pnpm test:integration tests/integration/dates-pieces`).
 *
 * Vraies actions de création (classique et à formules) et de révision ; seules les gardes, la
 * configuration et l'interrupteur des formules sont simulés. Lignes de TEST, retirées en
 * `afterAll`. Sans `DATABASE_URL`, ce fichier ÉCHOUE.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(async () => ({
    userId: "00000000-0000-4000-8000-0000000000aa",
    role: "super_admin",
  })),
  requireHabilitation: vi.fn(),
  logQualiopiActivity: vi.fn(async () => undefined),
}));
// `pendantLaCreation` : fait avancer l'horloge entre la lecture de l'année et le numéro.
const h = vi.hoisted(() => ({ pendantLaCreation: null as null | (() => void) }));
vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: async (cle: string) => {
    h.pendantLaCreation?.();
    return cle === "regime_tva" ? "assujetti" : "";
  },
}));

import { createDevisAction, reviseDevisAction } from "../../../src/server/actions/qualiopi/devis";

const db = new PrismaClient();
let clientId = "";

async function creer(): Promise<string> {
  const r = await createDevisAction({
    clientId,
    lignes: [{ designation: "Essai", quantite: 1, prixUnitaireHtCents: 10_000 }],
  });
  if ("error" in r) throw new Error(r.error);
  return r.data.numero;
}

const sequence = (numero: string): number => Number(numero.split("-").at(-1));
const a = (iso: string): void => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
};

beforeAll(async () => {
  const client = await db.client.create({
    data: {
      numero: `TEST-DEVIS-MINUIT-${Date.now()}`,
      raisonSociale: "Client d'essai",
      adresse: "2 rue de l'Essai, 00000 Essai",
    },
  });
  clientId = client.id;
});
afterEach(() => {
  h.pendantLaCreation = null;
  vi.useRealTimers();
});
afterAll(async () => {
  await db.devis.deleteMany({ where: { clientId } });
  await db.client.delete({ where: { id: clientId } });
  await db.$disconnect();
});

describe("devis autour de minuit, le 1er janvier", () => {
  it("de part et d'autre de minuit, et en même temps : deux séries sans trou ni doublon", async () => {
    a("2026-12-31T22:59:59Z");
    const veille = (await Promise.all([creer(), creer()])).sort();
    a("2026-12-31T23:00:00Z");
    const apres = (await Promise.all([creer(), creer()])).sort();

    expect(veille.map((n) => n.slice(0, 12))).toEqual(["AXI-DEV-2026", "AXI-DEV-2026"]);
    expect(sequence(veille[1]!)).toBe(sequence(veille[0]!) + 1);
    expect(apres.map((n) => n.slice(0, 12))).toEqual(["AXI-DEV-2027", "AXI-DEV-2027"]);
    expect(sequence(apres[1]!)).toBe(sequence(apres[0]!) + 1);
  });

  it("un devis déjà émis reste identique, et sa révision prend la série de Paris", async () => {
    a("2025-12-31T23:30:00Z"); // avant la bascule
    const numero = await creer();
    expect(numero.startsWith("AXI-DEV-2025-")).toBe(true);
    const origine = await db.devis.findUniqueOrThrow({ where: { numero } });
    await db.devis.update({ where: { id: origine.id }, data: { statut: "envoye" } });
    const avant = await db.devis.findUniqueOrThrow({ where: { id: origine.id } });

    a("2027-12-31T23:30:00Z");
    const r = await reviseDevisAction(origine.id);
    if ("error" in r) throw new Error(r.error);
    expect(r.data.numero.startsWith("AXI-DEV-2028-")).toBe(true);
    expect(await db.devis.findUniqueOrThrow({ where: { id: origine.id } })).toEqual(avant);
  });

  it("une création à cheval sur 1 h à Paris le 1er janvier prend bien la nouvelle année", async () => {
    a("2028-12-31T23:59:59.900Z");
    h.pendantLaCreation = () => vi.setSystemTime(new Date("2029-01-01T00:00:00.100Z"));
    expect((await creer()).startsWith("AXI-DEV-2029-")).toBe(true);
  });
});
