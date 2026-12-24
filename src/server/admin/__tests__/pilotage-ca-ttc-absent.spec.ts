/** Pilotage : une facture sans TTC compte HT + TVA dans l'émis par activité. */
import { describe, expect, it, vi } from "vitest";

// La chaîne d'imports atteint l'authentification, sans rapport avec ce calcul.
vi.mock("next-auth", () => ({
  default: () => ({ handlers: {}, auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn() }),
  AuthError: class extends Error {},
  CredentialsSignin: class extends Error {},
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
vi.mock("@/lib/prisma", () => {
  const facture = {
    activite: "audit",
    montantHtCents: 100_000,
    montantTvaCents: 20_000,
    montantTtcCents: null,
  };
  const modele = (nom: string) =>
    new Proxy(
      {},
      {
        get: (_c, methode: string) => (args?: { select?: Record<string, unknown> }) => {
          // La seule lecture de factures qui sélectionne `activite` est la ventilation.
          if (nom === "factureFormation" && methode === "findMany" && args?.select?.["activite"]) {
            return Promise.resolve([facture]);
          }
          if (methode === "count") return Promise.resolve(0);
          if (methode === "aggregate") return Promise.resolve({ _sum: {}, _count: {} });
          if (methode === "findMany" || methode === "groupBy") return Promise.resolve([]);
          return Promise.resolve(null);
        },
      },
    );
  return { prisma: new Proxy({}, { get: (_c, nom: string) => modele(nom) }) };
});

import { getPilotageDashboard } from "../pilotage-dashboard";

describe("pilotage, facture sans TTC", () => {
  it("émis par activité en HT + TVA", async () => {
    const d = await getPilotageDashboard("mois", "adm");
    const audit = d.financier.parActivite.find((l) => l.activite === "audit");
    expect(audit?.emisTtcCents).toBe(120_000);
  });
});
