import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ sollicitable: vi.fn(), ligne: vi.fn(), resoudre: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn() }));
vi.mock("@/lib/destinataires-internes", () => ({
  destinataireAlertesClients: () => "i@axion.test",
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findFirst: m.ligne } } }));
vi.mock("@/server/notifications/format", () => ({ formatParisDateTime: () => "" }));
vi.mock("@/server/notifications/personne", () => ({ lienConsole: (c: string) => c }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: m.resoudre }));
vi.mock("@/server/reviews/collaborateur-actif", () => ({
  collaborateurSollicitable: m.sollicitable,
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));

import { resoudreMembreDepuisSource } from "../copie-interne";

beforeEach(() => {
  vi.clearAllMocks();
  m.resoudre.mockResolvedValue({ type: "membre" });
  m.ligne.mockResolvedValue({ apporteurReseauId: "a1" });
});

describe("resoudreMembreDepuisSource : apporteur parti", () => {
  it("sollicitable : rattaché", async () => {
    m.sollicitable.mockResolvedValue(true);
    expect(await resoudreMembreDepuisSource("equipe-page:marie-lyon")).toEqual({
      slug: "marie-lyon",
      apporteurId: "a1",
    });
  });

  it("non sollicitable : aucun rattachement", async () => {
    m.sollicitable.mockResolvedValue(false);
    expect(await resoudreMembreDepuisSource("equipe-page:marie-lyon")).toBeNull();
  });

  it("lecture en échec : aucun rattachement (échec fermé)", async () => {
    m.sollicitable.mockRejectedValue(new Error("x"));
    expect(await resoudreMembreDepuisSource("equipe-page:marie-lyon")).toBeNull();
  });
});
