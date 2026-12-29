// Lot 6-H11 — nouveau dessin : budget et réglages avec les six rôles (formulaires cachés à qui ne
// peut pas écrire), réglage éteint = ancien rendu.
import { isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "super_admin", dessin: true }));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u", role: h.role } }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (u: string) => {
    throw new Error(`REDIRECT ${u}`);
  },
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () =>
    ["editor", "reader"].includes(h.role)
      ? { autorise: false, motif: "refus" }
      : { autorise: true, role: h.role },
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin", () => ({
  consoleDessinActif: () => h.dessin,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-paliers", () => ({
  challengesPaliersActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/challenge-budget", async (orig) => ({
  ...(await orig<typeof import("@/features/apporteurs-reseau/challenge-budget")>()),
  lireBudgetChallenges: async (annee: number) => ({
    annee,
    chiffres: {
      encaisseHtCents: 100000,
      primesCents: 6000,
      apporteursCents: 20000,
      complementairesHtCents: 0,
      nbAQualifier: 0,
      nbJournees: 0,
      margeParJourneeCents: null,
    },
    primesSurEncaissePct: 6,
    verseSurEncaissePct: 20,
    complementairesSurEncaissePct: 0,
    seuilPrimesPct: 5,
    seuilVersePct: 42,
    coutJourneeCents: null,
    enveloppes: (
      await orig<typeof import("@/features/apporteurs-reseau/challenge-budget")>()
    ).BLOCS_ENVELOPPE.map((bloc) => ({
      bloc,
      montantCents: null,
      consommeCents: 0,
      palier: null,
    })),
  }),
}));

import Budget from "../budget/page";

const rendre = async () => {
  const n = await Budget({
    params: Promise.resolve({ adminPrefix: "x" }),
    searchParams: Promise.resolve({}),
  });
  expect(isValidElement(n)).toBe(true);
  return renderToStaticMarkup(n);
};

beforeEach(() => {
  h.role = "super_admin";
  h.dessin = true;
});

describe("budget au nouveau dessin, les six rôles", () => {
  it.each(["super_admin", "admin"])("%s : lit les chiffres", async (role) => {
    h.role = role;
    expect(await rendre()).toContain("Enveloppes HT");
  });

  it.each(["responsable_qualite", "secretaire", "editor", "reader"])(
    "%s : refusé",
    async (role) => {
      h.role = role;
      expect(await rendre()).not.toContain("Enveloppes HT");
    },
  );

  it("seul le super administrateur a les formulaires", async () => {
    expect(await rendre()).toContain('name="montant"');
    h.role = "admin";
    expect(await rendre()).not.toContain("<form");
  });

  it("le seuil dépassé est dit", async () => {
    expect(await rendre()).toContain("Au-dessus du seuil réglé (5 %)");
  });

  it("réglage éteint : l'ancien écran", async () => {
    h.dessin = false;
    const html = await rendre();
    expect(html).not.toContain("Enveloppes HT");
    expect(html).toContain(">Enveloppes</h2>");
  });
});
