import { beforeEach, describe, expect, it, vi } from "vitest";

// « Copier le lien d'accès aux pièces » ne sert qu'un résilié NON classé dont le mode
// restreint reste ouvert (de l'argent est encore dû). Sinon l'accès est coupé.
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

const h = vi.hoisted(() => ({
  findUnique: vi.fn(),
  retraitDe: vi.fn(async () => null as Date | null),
  argentEnJeu: vi.fn(async () => true),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "OWNER" } }) }));
vi.mock("@/server/auth/habilitations", () => ({ peutEngager: () => true }));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurReseau: { findUnique: (...a: unknown[]) => h.findUnique(...a) } },
}));
vi.mock("../retrait", () => ({
  retraitDe: (...a: unknown[]) => h.retraitDe(...(a as [])),
  argentEnJeu: (...a: unknown[]) => h.argentEnJeu(...(a as [])),
}));
vi.mock("../jeton", () => ({ urlDossier: () => "https://exemple.test/lien" }));

import { lienArchiveAction } from "../actions-apporteurs";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

beforeEach(() => {
  vi.clearAllMocks();
  h.findUnique.mockResolvedValue({ id: ID, statut: "resilie", versionLien: 2 });
  h.retraitDe.mockResolvedValue(null);
  h.argentEnJeu.mockResolvedValue(true);
});

describe("lienArchiveAction", () => {
  it("résilié non classé avec argent en jeu → l'URL", async () => {
    expect(await lienArchiveAction({ apporteurId: ID })).toEqual({
      ok: true,
      message: "https://exemple.test/lien",
    });
  });
  it("résilié classé → refus, aucune URL", async () => {
    h.retraitDe.mockResolvedValue(new Date());
    const r = await lienArchiveAction({ apporteurId: ID });
    expect(r.ok).toBe(false);
    expect(r.message).not.toContain("https://");
  });
  it("contrat terminé sans argent en jeu → refus clair, aucune URL", async () => {
    h.argentEnJeu.mockResolvedValue(false);
    const r = await lienArchiveAction({ apporteurId: ID });
    expect(r).toEqual({ ok: false, message: "Contrat terminé : l'accès est coupé." });
  });
});
