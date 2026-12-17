import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: { apporteurResiliation: { findMany: vi.fn() } } }));

import { prisma } from "@/lib/prisma";

import { estEnPreavis, lirePreavisDesApporteurs } from "../preavis-affichage";
import {
  LIBELLE_EN_PREAVIS,
  dernierJourCourtDepuisEffet,
  phraseFinDeContrat,
} from "../preavis-textes";

// Notifiée le 1er décembre : effet le 1er janvier 00 h (Paris) = 31/12 23 h UTC ; fin du contrat le 31/12.
const EFFET = new Date("2026-12-31T23:00:00Z");

describe("IMP-24 : état « en préavis »", () => {
  it("dernier jour = veille de l'effet, en JJ/MM/AAAA", () => {
    expect(dernierJourCourtDepuisEffet(EFFET)).toBe("31/12/2026");
  });
  it("phrase exacte de la maquette, avec ou sans préavis", () => {
    expect(phraseFinDeContrat("31/12/2026", true)).toBe(
      "Fin du contrat : le 31/12/2026 (préavis de 30 jours).",
    );
    expect(phraseFinDeContrat("31/12/2026", false)).toBe("Fin du contrat : le 31/12/2026.");
    expect(LIBELLE_EN_PREAVIS).toBe("En préavis");
  });
  it("seul le 11.1 non exécuté à effet futur est en préavis", () => {
    const avant = new Date("2026-12-10T10:00:00Z");
    expect(estEnPreavis({ fondement: "11.1", executeeAt: null, effetLe: EFFET }, avant)).toBe(true);
    expect(estEnPreavis({ fondement: "11.2", executeeAt: null, effetLe: EFFET }, avant)).toBe(
      false,
    );
    expect(estEnPreavis({ fondement: "11.1", executeeAt: new Date(), effetLe: EFFET }, avant)).toBe(
      false,
    );
    expect(
      estEnPreavis(
        { fondement: "11.1", executeeAt: null, effetLe: EFFET },
        new Date("2027-01-02T00:00:00Z"),
      ),
    ).toBe(false);
    expect(estEnPreavis(null)).toBe(false);
  });
  it("la liste : une requête groupée, lecture seule, jamais d'exception si la table manque", async () => {
    const f = prisma.apporteurResiliation.findMany as unknown as ReturnType<typeof vi.fn>;
    expect(await lirePreavisDesApporteurs([])).toEqual({});
    expect(f).not.toHaveBeenCalled();
    f.mockResolvedValueOnce([
      {
        apporteurId: "a",
        effetLe: new Date(Date.now() + 864e5 * 20),
        fondement: "11.1",
        executeeAt: null,
      },
    ]);
    const r = await lirePreavisDesApporteurs(["a", "b"]);
    expect(Object.keys(r)).toEqual(["a"]);
    expect(f).toHaveBeenCalledTimes(1);
    f.mockRejectedValueOnce({ code: "P2021" });
    expect(await lirePreavisDesApporteurs(["a"])).toEqual({});
  });
});
