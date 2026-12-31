/** Année du numéro de devis autour de minuit : heure de Paris après `BASCULE`, inchangée avant. */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: { numeroEmis: { findMany: async () => [] } } }));

import { nextNumero } from "@/server/qualiopi/numbering/allocate";

const vide = async () => [];
const a = (iso: string): void => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
};
afterEach(() => {
  vi.useRealTimers();
});

describe("numéro de devis le 1er janvier", () => {
  // Les appelants passent `new Date().getFullYear()`, soit l'année UTC sur le serveur.
  const demander = () => nextNumero("devis", new Date().getUTCFullYear(), vide);

  it.each([
    ["2026-12-31T22:59:59Z", "AXI-DEV-2026-001"],
    ["2026-12-31T23:00:00Z", "AXI-DEV-2027-001"],
    ["2026-12-31T23:59:59Z", "AXI-DEV-2027-001"],
    ["2027-01-01T00:00:00Z", "AXI-DEV-2027-001"],
    ["2027-06-30T22:30:00Z", "AXI-DEV-2027-001"],
  ])("%s → %s", async (instant, attendu) => {
    a(instant);
    expect(await demander()).toBe(attendu);
  });

  it("avant la bascule : année UTC, comme les devis déjà émis", async () => {
    a("2025-12-31T23:30:00Z");
    expect(await demander()).toBe("AXI-DEV-2025-001");
  });

  it("une année demandée qui n'est pas l'année courante est respectée", async () => {
    a("2027-05-01T10:00:00Z");
    expect(await nextNumero("devis", 2026, vide)).toBe("AXI-DEV-2026-001");
  });

  it("les autres séries gardent l'année de l'appelant", async () => {
    a("2026-12-31T23:30:00Z");
    expect(await nextNumero("facture", 2026, vide)).toBe("AXI-FACT-2026-001");
  });
});

describe("année lue par les créations de devis", () => {
  it.each([
    ["src/server/actions/qualiopi/devis.ts", 2],
    ["src/server/actions/qualiopi/devis-formules.ts", 1],
  ])("%s lit l'année à l'heure des pièces", (fichier, appelants) => {
    const source = readFileSync(fichier, "utf8");
    expect(source.match(/const year = anneePiece\(new Date\(\)\);/g)).toHaveLength(appelants);
    expect(source).not.toMatch(/const year = new Date\(\)/);
  });
});
