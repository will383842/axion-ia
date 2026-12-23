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

  const ACCEPTEE = new Date("2026-12-19T10:00:00.000Z");
  const db = (demande: { rappelPersonneAt: Date | null } | null, creeAt: Date | null) => {
    const findFirst = vi.fn(async () => demande);
    const findUnique = vi.fn(async () => (creeAt ? { creeAt } : null));
    return {
      findFirst,
      findUnique,
      db: {
        teamMemberDemande: { findFirst },
        presentationEntreprise: { findUnique },
      } as never,
    };
  };

  it("vrai si la présentation a été créée par l'acceptation de cette demande", async () => {
    const t = db({ rappelPersonneAt: ACCEPTEE }, new Date(ACCEPTEE.getTime() + 20));
    expect(await presentationNeeDUneAcceptation("p1", t.db)).toBe(true);
    expect(t.findFirst).toHaveBeenCalledWith({
      where: { presentationId: "p1", regime: "garde_v3", rappelPersonneIssue: "acceptee" },
      select: { rappelPersonneAt: true },
    });
  });

  it("vrai malgré un léger écart d'horloge entre la base et l'application", async () => {
    const t = db({ rappelPersonneAt: ACCEPTEE }, new Date(ACCEPTEE.getTime() - 1_000));
    expect(await presentationNeeDUneAcceptation("p1", t.db)).toBe(true);
  });

  it("faux pour une présentation déclarée AVANT l'acceptation puis seulement liée : le démenti reste possible", async () => {
    const t = db({ rappelPersonneAt: ACCEPTEE }, new Date("2026-12-10T09:00:00.000Z"));
    expect(await presentationNeeDUneAcceptation("p1", t.db)).toBe(false);
  });

  it("faux sans demande liée (une déclaration ordinaire reste démentissable)", async () => {
    const t = db(null, new Date());
    expect(await presentationNeeDUneAcceptation("p1", t.db)).toBe(false);
  });

  it("faux si l'heure d'acceptation manque ou si la présentation est introuvable", async () => {
    expect(
      await presentationNeeDUneAcceptation("p1", db({ rappelPersonneAt: null }, new Date()).db),
    ).toBe(false);
    expect(
      await presentationNeeDUneAcceptation("p1", db({ rappelPersonneAt: ACCEPTEE }, null).db),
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
