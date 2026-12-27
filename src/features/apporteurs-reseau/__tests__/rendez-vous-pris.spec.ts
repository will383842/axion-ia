// N8 : un rendez-vous pris et pas encore validé remplace le compte à rebours, sans rien changer au délai.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ propositions: vi.fn(), source: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { propositionRendezVousPresentation: { findMany: h.propositions } },
}));
vi.mock("../statut-rendez-vous", async (orig) => ({
  ...(await orig<typeof import("../statut-rendez-vous")>()),
  lireSourceRendezVous: h.source,
}));

import { texteEtatAvecReste } from "@/app/apporteur/dossier/[id]/[jeton]/textes-declaration";

import { lireRendezVousPris } from "../rendez-vous-pris";

const LE = new Date("2027-01-15T12:00:00Z");
const date = () => "15/01";

describe("la phrase", () => {
  it("dit « Rendez-vous pris », même terme passé", () => {
    for (const jusquAu of [LE, null])
      expect(texteEtatAvecReste("reservee", jusquAu, null, date, true)).toBe(
        "Réservée · Rendez-vous pris",
      );
  });
  it("sans rendez-vous, et hors « Réservée », rien ne change", () => {
    expect(texteEtatAvecReste("reservee", LE, 3, date)).toContain("Il reste 3 jours");
    expect(texteEtatAvecReste("expiree", LE, null, date, true)).not.toContain("Rendez-vous pris");
  });
});

describe("lireRendezVousPris", () => {
  beforeEach(() => {
    h.propositions.mockReset().mockResolvedValue([]);
    h.source.mockReset().mockResolvedValue({ calendlyStatus: "scheduled", tenuAt: LE });
  });

  it("ligne : pris et non validé oui ; validé ou échu non", async () => {
    const lignes = new Map([
      ["a", { rendezVousPrisAt: LE, valideeAt: null }],
      ["b", { rendezVousPrisAt: LE, valideeAt: LE }],
      ["c", { rendezVousPrisAt: LE, echueAt: LE }],
    ]);
    expect([...(await lireRendezVousPris(lignes, ["a", "b", "c"]))]).toEqual(["a"]);
    expect(h.propositions).not.toHaveBeenCalled();
  });

  it("proposition ouverte : seuls les motifs sûrs sont demandés, ids de l'apporteur seuls", async () => {
    h.propositions.mockResolvedValue([{ presentationId: "a", rendezVousCle: "calendly:1" }]);
    expect([...(await lireRendezVousPris(new Map(), ["a"]))]).toEqual(["a"]);
    expect(h.propositions.mock.calls[0]![0].where).toEqual({
      presentationId: { in: ["a"] },
      ecarteeAt: null,
      retenueAt: null,
      motif: { in: ["lien_declaration", "email_exact"] },
    });
  });

  it("annulé ou introuvable : pas « pris »", async () => {
    h.propositions.mockResolvedValue([{ presentationId: "a", rendezVousCle: "calendly:1" }]);
    h.source.mockResolvedValueOnce({ calendlyStatus: "canceled", tenuAt: LE });
    expect((await lireRendezVousPris(new Map(), ["a"])).size).toBe(0);
    h.source.mockResolvedValueOnce(null);
    expect((await lireRendezVousPris(new Map(), ["a"])).size).toBe(0);
  });

  it("table absente : ensemble vide, pas d'erreur", async () => {
    h.propositions.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    expect((await lireRendezVousPris(new Map(), ["a"])).size).toBe(0);
  });
});
