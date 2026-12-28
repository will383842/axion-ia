// La fiche d'un challenge : une panne de lecture des primes se dit, elle ne vaut pas zéro.
import { isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ compter: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-primes", () => ({
  challengesPrimesActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireChallenge: async () => ({
    id: "11111111-1111-4111-8111-111111111111",
    titre: "Essai",
    statut: "archive",
    publieAt: new Date("2026-01-01"),
    debutLe: "2026-01-01",
    finLe: "2026-01-31",
    produit: "journee_ia",
    seuil: 1,
    primeHtCents: 100,
    reglement: "",
    affiche: null,
  }),
}));
vi.mock("@/features/apporteurs-reseau/complements-a-valider", () => ({
  lireComplementsAValider: async () => [],
}));
vi.mock("@/lib/prisma", () => ({ prisma: { challengePrime: { count: h.compter } } }));

import Page from "../page";

/** L'action posée dans l'en-tête de la page. */
function actions(n: ReactNode): ReactNode {
  if (Array.isArray(n)) return n.map(actions).find(Boolean) ?? null;
  if (!isValidElement<{ actions?: ReactNode; children?: ReactNode }>(n)) return null;
  return n.props.actions ?? actions(n.props.children);
}

const bouton = async () =>
  renderToStaticMarkup(
    <>
      {actions(
        await Page({
          params: Promise.resolve({
            adminPrefix: "x",
            id: "11111111-1111-4111-8111-111111111111",
          }),
          searchParams: Promise.resolve({}),
        }),
      )}
    </>,
  );

describe("bouton « Primes »", () => {
  it("compte les primes à valider", async () => {
    h.compter.mockResolvedValue(2);
    expect(await bouton()).toContain("Primes à valider (2)");
  });
  it("panne : « nombre indisponible », jamais un zéro silencieux", async () => {
    h.compter.mockRejectedValue(new Error("base muette"));
    expect(await bouton()).toContain("Primes (nombre indisponible)");
  });
});
