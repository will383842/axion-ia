/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ actif: true, lignes: [] as Array<Record<string, unknown>> }));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fenetreRappel: "equipe.fenetre_rappel" },
  interrupteurEquipeActif: async () => h.actif,
}));

import { compterDemandesARappeler } from "./demandes-nav-counts";

const paris = (l: string) => new Date(`${l}:00+01:00`);

function ligne(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    informe: "avec_coordonnees",
    creeAt: paris("2026-12-08T09:30"),
    transmiseAt: paris("2026-12-08T09:31"),
    fenetreRappelFinAt: paris("2026-12-08T13:31"),
    rappelPersonneAt: null,
    repriseAt: null,
    repriseMotif: null,
    rappelAxionAt: null,
    rappelAxionIssue: null,
    relance1At: null,
    relance2At: null,
    relancesMotif: null,
    calendlyEventId: null,
    issue: "en_cours",
    ...over,
  };
}

function db() {
  return {
    teamMemberDemande: { findMany: async () => h.lignes },
    emailLog: { findMany: async () => [] },
  } as never;
}

beforeEach(() => {
  h.actif = true;
  h.lignes = [];
});

describe("compterDemandesARappeler [DEM-1j]", () => {
  it("compte les phases « maintenant » et « alerte », pas les fenêtres", async () => {
    h.lignes = [
      ligne("fenetre"), // à 14 h : fenêtre échue → maintenant
      ligne("encore", { fenetreRappelFinAt: paris("2026-12-09T10:00") }),
    ];
    expect(await compterDemandesARappeler(paris("2026-12-08T14:00"), db())).toEqual({
      maintenant: 1,
      nonRecontactes: 0,
    });
  });
  it("l'alerte compte dans les deux nombres", async () => {
    h.lignes = [ligne("a"), ligne("b", { fenetreRappelFinAt: paris("2026-12-08T15:30") })];
    expect(await compterDemandesARappeler(paris("2026-12-08T16:00"), db())).toEqual({
      maintenant: 2,
      nonRecontactes: 1,
    });
  });
  it("erreur de lecture → zéro", async () => {
    const casse = {
      teamMemberDemande: {
        findMany: async () => {
          throw new Error("x");
        },
      },
    } as never;
    expect(await compterDemandesARappeler(new Date(), casse)).toEqual({
      maintenant: 0,
      nonRecontactes: 0,
    });
  });
  it("interrupteur éteint → règle #12 (18 h 01 oui, 17 h 59 non)", async () => {
    h.actif = false;
    const base = {
      teamMemberDemande: {
        findMany: async () => [{ submissionId: "s", creeAt: paris("2026-12-08T10:00") }],
      },
    } as never;
    expect((await compterDemandesARappeler(paris("2026-12-08T17:59"), base)).maintenant).toBe(0);
    expect((await compterDemandesARappeler(paris("2026-12-08T18:01"), base)).maintenant).toBe(1);
  });
});

describe("compterDemandesNav [L7]", () => {
  it("interrupteur éteint : la pastille ne change pas", async () => {
    h.actif = false;
    const { compterDemandesNav } = await import("./demandes-nav-counts");
    const db = {
      teamMemberDemande: { findMany: async () => [], count: async () => 5 },
      emailLog: { findMany: async () => [] },
      siteSetting: { findMany: async () => [] },
    } as never;
    const r = await compterDemandesNav(paris("2026-12-08T14:00"), db);
    expect(r.nonRecontactes).toBe(0);
  });
});
