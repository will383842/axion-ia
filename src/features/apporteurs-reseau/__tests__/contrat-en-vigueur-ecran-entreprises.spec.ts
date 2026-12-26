// @vitest-environment node
/** L'écran « Entreprises » suit la version EN VIGUEUR : signature, ou avenant ayant pris effet. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ version: "2.9", avenants: [] as unknown[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: () => ({
        findUnique: async () => ({
          id: "A",
          statut: "signe",
          pieces: [],
          signatureApporteur: { version: h.version },
        }),
        findFirst: async () => null,
        findMany: async () => [],
      }),
    },
  ),
}));
vi.mock("../avenant/depot", () => ({ lireAvenantEnregistre: async () => h.avenants }));

import { lireDossier } from "../donnees";

const av = (versionCible: string, jours: number) => ({
  statut: "enregistre",
  versionCible,
  enregistreAt: new Date(Date.now() + jours * 86_400_000),
});
const lu = async () => (await lireDossier("A"))?.contratSigne2_11;

beforeEach(() => {
  h.version = "2.9";
  h.avenants = [];
});

describe("contratSigne2_11", () => {
  it.each([
    ["2.6 seul", "2.6", [], false],
    ["2.9 seul", "2.9", [], false],
    ["2.11 signée", "2.11", [], true],
    ["n° 1 seul", "2.6", [av("2.8", -9)], false],
    ["n° 2 en vigueur", "2.9", [av("2.11", -1)], true],
    ["n° 1 puis n° 2", "2.6", [av("2.8", -9), av("2.11", -1)], true],
    ["n° 2 à venir", "2.9", [av("2.11", 3)], false],
    ["n° 4 en vigueur", "2.6", [av("2.13", -1)], true],
  ])("%s", async (_n, v, a, attendu) => {
    h.version = v;
    h.avenants = a;
    expect(await lu()).toBe(attendu);
  });
});
