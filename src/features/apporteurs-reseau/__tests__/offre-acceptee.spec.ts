// L'origine « née d'une acceptation » se lit dans la demande liée, jamais dans la note de la présentation (G1).
import { describe, expect, it, vi } from "vitest";

import { ISSUE_ACCEPTEE, REGIME_GARDE } from "@/server/equipe/demandes/garde-repository";

import {
  ISSUE_OFFRE_ACCEPTEE,
  presentationNeeDUneAcceptation,
  REGIME_OFFRE,
} from "../offre-acceptee";

describe("presentationNeeDUneAcceptation", () => {
  it("les valeurs lues sont celles que l'acceptation écrit (sinon le garde-fou ne verrait plus rien)", () => {
    expect(REGIME_OFFRE).toBe(REGIME_GARDE);
    expect(ISSUE_OFFRE_ACCEPTEE).toBe(ISSUE_ACCEPTEE);
  });

  it("vrai si une demande du régime, acceptée, est liée à la présentation", async () => {
    const findFirst = vi.fn(async () => ({ id: "d1" }));
    expect(
      await presentationNeeDUneAcceptation("p1", { teamMemberDemande: { findFirst } } as never),
    ).toBe(true);
    expect(findFirst).toHaveBeenCalledWith({
      where: { presentationId: "p1", regime: "garde_v3", rappelPersonneIssue: "acceptee" },
      select: { id: true },
    });
  });

  it("faux sans demande liée (une déclaration ordinaire reste démentissable)", async () => {
    const findFirst = vi.fn(async () => null);
    expect(
      await presentationNeeDUneAcceptation("p1", { teamMemberDemande: { findFirst } } as never),
    ).toBe(false);
  });

  it("colonne absente (P2022) : faux ; autre erreur : relancée", async () => {
    const absent = vi.fn(async () => {
      throw Object.assign(new Error("x"), { code: "P2022" });
    });
    expect(
      await presentationNeeDUneAcceptation("p1", {
        teamMemberDemande: { findFirst: absent },
      } as never),
    ).toBe(false);
    const panne = vi.fn(async () => {
      throw new Error("panne");
    });
    await expect(
      presentationNeeDUneAcceptation("p1", { teamMemberDemande: { findFirst: panne } } as never),
    ).rejects.toThrow("panne");
  });
});
