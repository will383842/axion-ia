import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurResiliation: { findMany: vi.fn() }, apporteurReseau: { findMany: vi.fn() } },
}));

import { prisma } from "@/lib/prisma";

import { estEnPreavis, lirePreavisDesApporteurs } from "../preavis-affichage";
// Importé en tête : chargé dans un essai, ce module lourd prenait à lui seul presque tout le délai.
import { dernierJourDuContrat, jourLong } from "../resiliation";
import {
  LIBELLE_EN_PREAVIS,
  dernierJourCourtDepuisEffet,
  jourCourtParis,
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
  it("bornes de l'effet : une seconde avant = préavis, à l'instant et après = fini", () => {
    const r = { fondement: "11.1", executeeAt: null, effetLe: EFFET };
    expect(estEnPreavis(r, new Date("2026-12-31T22:59:59Z"))).toBe(true);
    expect(estEnPreavis(r, new Date("2026-12-31T23:00:00Z"))).toBe(false);
    expect(estEnPreavis(r, new Date("2027-01-01T12:00:00Z"))).toBe(false);
  });
  it("heure d'été : effet le 30/06/2026 à 22 h UTC (1er juillet 00 h Paris) → dernier jour 30/06/2026", () => {
    expect(dernierJourCourtDepuisEffet(new Date("2026-06-30T22:00:00Z"))).toBe("30/06/2026");
  });
  it("même dernier jour que dernierJourDuContrat (resiliation.ts), hiver comme été", () => {
    for (const iso of ["2026-12-31T23:00:00Z", "2026-06-30T22:00:00Z", "2027-03-27T23:00:00Z"]) {
      const d = new Date(iso);
      expect(dernierJourCourtDepuisEffet(d)).toBe(jourCourtParis(dernierJourDuContrat(d)));
    }
  });
  it("la liste : une requête groupée, lecture seule, jamais d'exception si la table manque", async () => {
    const f = prisma.apporteurResiliation.findMany as unknown as ReturnType<typeof vi.fn>;
    expect(await lirePreavisDesApporteurs([])).toEqual({});
    expect(f).not.toHaveBeenCalled();
    const sig = prisma.apporteurReseau.findMany as unknown as ReturnType<typeof vi.fn>;
    sig.mockResolvedValueOnce([{ id: "a" }]);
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
    expect(sig.mock.calls[0]![0].where.statut).toBe("signe");
    // Aucun signé parmi les ids : aucune lecture de résiliation.
    sig.mockResolvedValueOnce([]);
    expect(await lirePreavisDesApporteurs(["x"])).toEqual({});
    expect(f).toHaveBeenCalledTimes(1);
    sig.mockResolvedValueOnce([{ id: "a" }]);
    f.mockRejectedValueOnce({ code: "P2021" });
    expect(await lirePreavisDesApporteurs(["a"])).toEqual({});
  });
});

describe("le premier du mois s'écrit « 1er » (fiche et e-mails de résiliation)", () => {
  it.each([
    ["2027-01-31T23:30:00Z", "1er février 2027"],
    ["2027-01-01T12:00:00Z", "1er janvier 2027"],
    ["2027-01-11T12:00:00Z", "11 janvier 2027"],
    ["2027-01-21T12:00:00Z", "21 janvier 2027"],
    ["2027-01-31T12:00:00Z", "31 janvier 2027"],
  ])("%s : %s", (iso, attendu) => expect(jourLong(new Date(iso))).toBe(attendu));
});
