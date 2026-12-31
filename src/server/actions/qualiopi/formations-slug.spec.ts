/**
 * REFONTE-502 (D1, D2) — le slug d'une formation : déjà pris = refus sous le champ
 * (jamais une page d'erreur), mal écrit = refus en français.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { offreSite: { findUnique: vi.fn() }, formation: { create: vi.fn() } },
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn().mockResolvedValue({ userId: "admin-1", role: "super_admin" }),
  requireAdminPublish: vi.fn(),
  logQualiopiActivity: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/server/qualiopi/formations/numbering", () => ({
  allocateFormationNumero: vi.fn().mockResolvedValue("AXI-FORM-2026-001"),
}));
vi.mock("@/server/actions/qualiopi/_revalidate", () => ({ revalidateFormationPages: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { createFormationAction } from "./formations";

const m = prisma as unknown as {
  offreSite: { findUnique: ReturnType<typeof vi.fn> };
  formation: { create: ReturnType<typeof vi.fn> };
};

const saisie = (slug: string) => ({
  titre: "IA express",
  slug,
  offreSiteId: "f1234567-89ab-4def-8123-456789abcdef",
  dureeHeures: 7,
  modalite: "presentiel" as const,
});

const unicite = (target: unknown) =>
  Object.assign(new Error("Unique constraint failed"), { code: "P2002", meta: { target } });

beforeEach(() => {
  vi.clearAllMocks();
  m.offreSite.findUnique.mockResolvedValue({
    id: "o1",
    actif: true,
    dureeHeuresMin: 1,
    dureeHeuresMax: 35,
  });
  m.formation.create.mockResolvedValue({ id: "f1", numero: "AXI-FORM-2026-001" });
});

describe("createFormationAction — slug déjà pris", () => {
  it.each([[["slug"]], ["formations_slug_key"]])(
    "rend un refus sous le champ, sans réessayer (cible %j)",
    async (cible) => {
      m.formation.create.mockRejectedValue(unicite(cible));
      const r = await createFormationAction(saisie("ia-express"));
      expect(r).toEqual({ error: expect.stringMatching(/déjà utilisé/), champ: "slug" });
      expect(m.formation.create).toHaveBeenCalledTimes(1);
    },
  );

  it("une collision du NUMÉRO reste réessayée", async () => {
    m.formation.create
      .mockRejectedValueOnce(unicite(["numero"]))
      .mockResolvedValueOnce({ id: "f1", numero: "AXI-FORM-2026-002" });
    const r = await createFormationAction(saisie("ia-express"));
    expect(r).toEqual({ data: { id: "f1", numero: "AXI-FORM-2026-002" } });
    expect(m.formation.create).toHaveBeenCalledTimes(2);
  });
});

describe("createFormationAction — forme du slug", () => {
  it.each(["Mauvais Slug !", "Éàç / espace", "-debut", "fin-", "deux--tirets", "a_b"])(
    "refuse « %s » en français, sous le champ",
    async (slug) => {
      const r = await createFormationAction(saisie(slug));
      expect(r).toEqual({ error: expect.stringMatching(/minuscules/), champ: "slug" });
      expect(m.formation.create).not.toHaveBeenCalled();
    },
  );

  it.each(["ia", "ia-express-2", "7-heures"])("accepte « %s »", async (slug) => {
    await expect(createFormationAction(saisie(slug))).resolves.toHaveProperty("data");
  });
});
