/** « À traiter » compte les compléments proposés : réglage allumé, administrateurs seulement. */
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lus: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationComplement: {
      findMany: async (a: unknown) => {
        h.lus(a);
        return [
          { proposeLe: new Date("2027-01-05T09:00:00Z") },
          { proposeLe: new Date("2027-01-03T09:00:00Z") },
        ];
      },
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({ idsRetires: async () => new Set() }));

import { lireComplementATraiter } from "../apporteurs-complement-a-traiter";

const ligne = async (contrats: boolean) =>
  (await lireComplementATraiter("/fr/p", new Date(), { contrats })).ajouts.find(
    (a) => a.cle === "complements-a-decider",
  );

afterEach(() => {
  vi.unstubAllEnvs();
  h.lus.mockClear();
});

describe("compléments à décider", () => {
  it("allumé, administrateur : le nombre, le plus ancien et le lien", async () => {
    vi.stubEnv("APPORTEUR_COMPLETER_ENABLED", "true");
    expect(await ligne(true)).toMatchObject({
      famille: "Entreprises",
      nombre: 2,
      plusAncien: new Date("2027-01-03T09:00:00Z"),
      href: "/fr/p/apporteurs/entreprises",
    });
    expect(h.lus.mock.calls[0]![0]).toMatchObject({ where: { statut: "propose" } });
  });
  it.each([
    ["éteint", "false", true],
    ["autre rôle", "true", false],
  ])("%s : aucune ligne, aucune lecture", async (_t, reglage, contrats) => {
    vi.stubEnv("APPORTEUR_COMPLETER_ENABLED", reglage as string);
    expect(await ligne(contrats as boolean)).toBeUndefined();
    expect(h.lus).not.toHaveBeenCalled();
  });
});
