// [E10b] Lectures de l'écran d'affectation : liste « Affectations faites par Williams », ligne de journal.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ affs: vi.fn(), une: vi.fn(), pres: vi.fn(), app: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v.replace(/^c\((.*)\)$/, "$1") }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAffectationForcee: {
      findMany: (...a: unknown[]) => h.affs(...a),
      findFirst: (...a: unknown[]) => h.une(...a),
    },
    presentationEntreprise: { findMany: (...a: unknown[]) => h.pres(...a) },
    apporteurReseau: { findMany: (...a: unknown[]) => h.app(...a) },
  },
}));

import {
  lireAffectationDeLaDemande,
  lireAffectationsDe,
  lireCollaborateursAffectables,
} from "../affectations-console";

const ligne = {
  id: "x1",
  creeAt: new Date("2026-12-08T10:00:00Z"),
  siren: "732829320",
  motif: "Visio tenue avec Will, commande confirmée.",
  presentationId: "p1",
};

describe("affectations-console [E10b]", () => {
  it("liste d'un collaborateur : date, entreprise, motif", async () => {
    h.affs.mockResolvedValue([ligne]);
    h.pres.mockResolvedValue([{ id: "p1", denomination: "Atelier Z" }]);
    const r = await lireAffectationsDe("a1");
    expect(r).toEqual([
      {
        id: "x1",
        creeAt: ligne.creeAt,
        siren: "732829320",
        motif: ligne.motif,
        entreprise: "Atelier Z",
      },
    ]);
    expect(h.affs.mock.calls[0]![0].where).toEqual({ apporteurId: "a1" });
  });
  it("table pas encore migrée : liste vide, jamais d'exception", async () => {
    h.affs.mockRejectedValue({ code: "P2021" });
    expect(await lireAffectationsDe("a1")).toEqual([]);
    h.une.mockRejectedValue({ code: "P2021" });
    expect(await lireAffectationDeLaDemande("d1")).toBeNull();
  });
  it("une autre panne remonte", async () => {
    h.affs.mockRejectedValue(new Error("boom"));
    await expect(lireAffectationsDe("a1")).rejects.toThrow("boom");
  });
  it("affectation d'une demande : la ligne, ou rien", async () => {
    h.une.mockResolvedValue(ligne);
    h.pres.mockResolvedValue([{ id: "p1", denomination: "Atelier Z" }]);
    expect((await lireAffectationDeLaDemande("d1"))?.motif).toBe(ligne.motif);
    h.une.mockResolvedValue(null);
    expect(await lireAffectationDeLaDemande("d2")).toBeNull();
  });
  it("collaborateurs affectables : signés seulement, nom déchiffré, ordre alphabétique", async () => {
    h.app.mockResolvedValue([
      { id: "b", prenom: "c(Zoé)", nom: "c(Martin)" },
      { id: "a", prenom: "c(Alice)", nom: "c(Durand)" },
    ]);
    const r = await lireCollaborateursAffectables();
    expect(r.map((x) => x.libelle)).toEqual(["Alice Durand", "Zoé Martin"]);
    expect(h.app.mock.calls[0]![0].where).toEqual({ statut: "signe" });
  });
});
