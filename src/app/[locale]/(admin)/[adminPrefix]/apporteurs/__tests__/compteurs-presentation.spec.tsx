/** Lot 5-F4 — les deux compteurs de la fiche : totaux, lignes éteintes écartées, éteint sans lecture. */
// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ parts: vi.fn(), primes: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: { findMany: m.parts },
    challengePrime: { findMany: m.primes },
  },
}));
vi.mock("@/features/apporteurs-reseau/prime-challenge", () => ({
  STATUTS_COMMISSION_ETEINTE: ["annulee", "retenue", "reprise"],
}));
vi.mock("@/components/admin/ui", () => ({
  AdminCard: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));

import { CompteursPresentation, lireCompteursPresentation } from "../[id]/compteurs-presentation";

beforeEach(() => {
  vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "true");
  m.parts.mockResolvedValue([
    { statut: "a_qualifier", montantCents: null },
    { statut: "due", montantCents: 111 },
    { statut: "annulee", montantCents: 999 },
  ]);
  m.primes.mockResolvedValue([{ montantHtCents: 222, montantCorrigeHtCents: 200 }]);
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("compteurs « Présenter un contact »", () => {
  it("deux totaux, l'annulé écarté, le montant corrigé retenu", async () => {
    const vu = await lireCompteursPresentation("a", true);
    expect(vu).toEqual({
      part: { nombre: 2, sansMontant: 1, totalCents: 111 },
      primes: { nombre: 1, sansMontant: 0, totalCents: 200 },
    });
    const c = render(<CompteursPresentation vu={vu!} />).container;
    expect(c.textContent).toContain("dont 1 sans montant");
  });

  it.each([
    ["rôle sans les données de la fiche", "true", false],
    ["réglage éteint", "", true],
  ])("%s : rien n'est lu", async (_, reglage, autorise) => {
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", reglage);
    expect(await lireCompteursPresentation("a", autorise)).toBeNull();
    expect(m.parts).not.toHaveBeenCalled();
    expect(m.primes).not.toHaveBeenCalled();
  });

  it("panne : dite à l'écran", async () => {
    m.parts.mockRejectedValue(new Error("panne"));
    expect(await lireCompteursPresentation("a", true)).toBe("erreur");
  });
});
