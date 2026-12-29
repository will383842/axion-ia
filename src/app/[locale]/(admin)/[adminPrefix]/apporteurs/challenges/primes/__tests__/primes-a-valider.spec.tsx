// Lot 6-H11 — « Primes à valider » : droits des six rôles, réglage éteint, aucun nom hors liste A2,
// montants repris tels quels, et aucun formulaire sur la page (les gestes restent au challenge).
import { isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin",
  dessin: true,
  paliers: true,
  lectures: 0,
  primes: [] as Record<string, unknown>[],
  versements: [] as Record<string, unknown>[],
  primeDuChallenge: 15000 as number | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u", role: h.role } }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (u: string) => {
    throw new Error(`REDIRECT ${u}`);
  },
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...r}>
      {children}
    </a>
  ),
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin", () => ({
  consoleDessinActif: () => h.dessin,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-primes", () => ({
  challengesPrimesActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-paliers", () => ({
  challengesPaliersActifs: () => h.paliers,
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengePrimeVersement: { findMany: async () => h.versements },
    challengePrime: {
      findMany: async () => {
        h.lectures += 1;
        return h.primes;
      },
    },
    challengeApporteur: {
      findMany: async () => [
        { id: "c1", titre: "Essai de mars", primeHtCents: h.primeDuChallenge },
      ],
    },
    apporteurReseau: {
      findMany: async () => [{ id: "a1", prenom: "Camille", nom: "Inventée" }],
    },
  },
}));

import Page from "../page";

const prime = (id: string, statut: string, plus: Record<string, unknown> = {}) => ({
  id,
  statut,
  challengeId: "c1",
  apporteurId: "a1",
  nbJournees: 2,
  atteintLe: new Date("2027-03-20"),
  montantHtCents: 60000,
  montantCorrigeHtCents: null,
  ...plus,
});

const rendre = async (vue?: string) => {
  const n = await Page({
    params: Promise.resolve({ adminPrefix: "x" }),
    searchParams: Promise.resolve(vue ? { vue } : {}),
  });
  expect(isValidElement(n)).toBe(true);
  return renderToStaticMarkup(n).replace(/[  ]/g, " ");
};

beforeEach(() => {
  h.role = "super_admin";
  h.dessin = true;
  h.paliers = true;
  h.lectures = 0;
  h.primeDuChallenge = 15000;
  h.primes = [
    prime("p1", "a_valider"),
    prime("p2", "a_valider", { montantCorrigeHtCents: 30000 }),
    prime("p3", "a_reprendre"),
    prime("p4", "validee"),
  ];
  h.versements = [{ primeId: "p4", montantHtCents: 10000 }];
});

describe("droits, les six rôles", () => {
  it.each(["super_admin", "admin"])("%s : voit les noms", async (role) => {
    h.role = role;
    expect(await rendre()).toContain("Camille Inventée");
  });

  it.each(["responsable_qualite", "secretaire", "editor", "reader"])(
    "%s : refusé, aucun nom, aucune lecture",
    async (role) => {
      h.role = role;
      const html = await rendre();
      expect(html).not.toContain("Camille");
      expect(h.lectures).toBe(0);
    },
  );

  it("seul le super administrateur lit « Décider », un administrateur « Voir »", async () => {
    expect(await rendre()).toContain(">Décider<");
    h.role = "admin";
    const html = await rendre();
    expect(html).not.toContain(">Décider<");
    expect(html).toContain(">Voir<");
  });
});

describe("la page", () => {
  it("réglage éteint : introuvable", async () => {
    h.dessin = false;
    await expect(rendre()).rejects.toThrow("NOT_FOUND");
  });

  it("primes et compléments à valider, avec leur total ; aucun formulaire", async () => {
    const html = await rendre();
    expect(html).toContain("À valider (3)");
    expect(html).toContain("À reprendre (1)");
    // 600 + 300 (corrigée) + 100 (complément).
    expect(html).toMatch(/1 000 €/);
    expect(html).not.toContain("<form");
    expect(html).toContain("/apporteurs/challenges/c1/primes?prime=p1#prime-p1");
  });

  it("un montant inconnu : pas de total", async () => {
    h.primes = [prime("p1", "a_valider", { montantHtCents: null })];
    h.versements = [];
    h.primeDuChallenge = null;
    const html = await rendre();
    expect(html).not.toContain("À valider, HT");
    expect(html).toContain("Montant inconnu");
  });

  it("à reprendre : la prime seule", async () => {
    const html = await rendre("autres");
    expect(html).toContain("À reprendre");
    expect(html).not.toContain("?prime=p1#");
    expect(html).toContain("?prime=p3#prime-p3");
  });
});
