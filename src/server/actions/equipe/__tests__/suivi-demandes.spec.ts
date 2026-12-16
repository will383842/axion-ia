/**
 * @vitest-environment node
 */
// [Partie B, PR 12] Console : compléter le SIRET. Administrateur revérifié, aucune mesure des collaborateurs.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  admin: vi.fn(),
  completer: vi.fn(),
  demande: vi.fn(),
  event: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/equipe-garde", () => ({
  exigerAdministrateur: (...a: unknown[]) => h.admin(...a),
}));
vi.mock("@/features/apporteurs-reseau/suivi-demande-page", () => ({
  completerSiretConsole: (...a: unknown[]) => h.completer(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findUnique: (...a: unknown[]) => h.demande(...a) },
    teamMemberEvent: { create: (...a: unknown[]) => h.event(...a) },
  },
}));

import { completerSiretDemande } from "../suivi-demandes";

const ID = "6f1c9b0e-1b6a-4d3e-9f7a-2c3d4e5f6a7b";

beforeEach(() => {
  vi.clearAllMocks();
  h.admin.mockResolvedValue({ userId: "admin1" });
  h.completer.mockResolvedValue({ ok: true, affectation: "provisoire" });
  h.demande.mockResolvedValue({ memberId: "m1" });
});

describe("completerSiretDemande", () => {
  it("refuse sans administrateur, avant tout accès base", async () => {
    h.admin.mockRejectedValue(new Error("non"));
    const r = await completerSiretDemande(ID, "73282932000074");
    expect(r.ok).toBe(false);
    expect(h.completer).not.toHaveBeenCalled();
  });

  it("identifiant illisible : refus", async () => {
    expect((await completerSiretDemande("x", "73282932000074")).ok).toBe(false);
    expect(h.completer).not.toHaveBeenCalled();
  });

  it("complète le SIRET au nom de l'administrateur et trace sans le SIRET", async () => {
    const maintenant = new Date("2026-12-16T10:00:00Z");
    const r = await completerSiretDemande(ID, "73282932000074", maintenant);
    expect(r).toEqual({ ok: true, message: "SIRET complété." });
    expect(h.completer).toHaveBeenCalledWith(ID, "73282932000074", "admin1", maintenant);
    expect(JSON.stringify(h.event.mock.calls[0]![0])).not.toContain("73282932000074");
  });

  it("SIRET refusé par les règles : message rendu, aucune trace", async () => {
    h.completer.mockResolvedValue({ ok: false, message: "Numéro SIRET invalide" });
    const r = await completerSiretDemande(ID, "12");
    expect(r).toEqual({ ok: false, erreur: "Numéro SIRET invalide" });
    expect(h.event).not.toHaveBeenCalled();
  });
});

describe("interdits de l'écran de suivi (comme la console des demandes)", () => {
  const FICHIERS = [
    "src/app/[locale]/(admin)/[adminPrefix]/collaborateurs/demandes/suivi/page.tsx",
    "src/features/apporteurs-reseau/suivi-demande-page.ts",
    "src/app/apporteur/dossier/[id]/[jeton]/demandes/SuiviDemande.tsx",
  ];
  const sans = (s: string) => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  for (const f of FICHIERS) {
    it(`${f} : ni moyenne, ni taux, ni classement, ni retard, aucun envoi`, () => {
      const src = sans(readFileSync(join(process.cwd(), f), "utf8"));
      expect(src).not.toMatch(/\b(moyenne|taux|classement|en retard|réactivité)\b/i);
      expect(src).not.toMatch(/enqueueEmail|sendEmail|telegram/i);
    });
  }
});
