/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  changerEtatGarde,
  etatGardeDepuisLigne,
  ETATS_GARDE,
  ISSUE_ACCEPTEE,
  lireGarde,
  MOTIF_OFFRE_CADUQUE,
  TRANSITIONS_GARDE,
  transitionGardeAutorisee,
  type LigneGarde,
} from "../garde-repository";

const T0 = new Date("2026-12-16T10:00:00.000Z");
const LIMITE = new Date("2026-12-16T17:00:00.000Z");
const PROMESSE = new Date("2026-12-16T18:00:00.000Z");

function vide(): LigneGarde {
  return {
    id: "d1",
    majAt: new Date("2026-12-16T09:00:00.000Z"),
    regime: null,
    gardeJusquAt: null,
    promesseClientAt: null,
    rappelPersonneAt: null,
    rappelPersonneIssue: null,
    repriseAt: null,
    repriseMotif: null,
  };
}

const h = {
  ligne: null as LigneGarde | null,
  ecrit: [] as Array<Record<string, unknown>>,
  erreur: null as unknown,
};

function db() {
  return {
    teamMemberDemande: {
      findUnique: async () => {
        if (h.erreur) throw h.erreur;
        return h.ligne ? { ...h.ligne } : null;
      },
      updateMany: async (a: { where: { majAt: Date }; data: Record<string, unknown> }) => {
        if (!h.ligne || a.where.majAt.getTime() !== h.ligne.majAt.getTime()) return { count: 0 };
        h.ecrit.push(a.data);
        h.ligne = {
          ...h.ligne,
          ...(a.data as object),
          majAt: new Date(h.ligne.majAt.getTime() + 1),
        } as LigneGarde;
        return { count: 1 };
      },
    },
  } as never;
}

beforeEach(() => {
  h.ligne = vide();
  h.ecrit = [];
  h.erreur = null;
});

describe("état calculé : une offre, trois issues", () => {
  it("hors régime : RECUE ; offre posée : GARDEE", () => {
    expect(etatGardeDepuisLigne(vide())).toBe("RECUE");
    expect(etatGardeDepuisLigne({ ...vide(), regime: "garde_v3", gardeJusquAt: LIMITE })).toBe(
      "GARDEE",
    );
  });
  it("acceptée : RESERVEE, quelle que soit l'ancienne valeur d'issue", () => {
    for (const issue of [ISSUE_ACCEPTEE, "joint"]) {
      expect(
        etatGardeDepuisLigne({
          ...vide(),
          regime: "garde_v3",
          gardeJusquAt: LIMITE,
          rappelPersonneAt: T0,
          rappelPersonneIssue: issue,
        }),
      ).toBe("RESERVEE");
    }
  });
  it("offre caduque : REPRISE (prise en charge par la Société)", () => {
    expect(
      etatGardeDepuisLigne({
        ...vide(),
        regime: "garde_v3",
        gardeJusquAt: LIMITE,
        repriseAt: LIMITE,
        repriseMotif: MOTIF_OFFRE_CADUQUE,
      }),
    ).toBe("REPRISE");
  });
});

describe("table des transitions", () => {
  it("RESERVEE et REPRISE sont terminales : aucun retour, aucune dérogation, aucune vérification", () => {
    expect(TRANSITIONS_GARDE.RESERVEE).toEqual([]);
    expect(TRANSITIONS_GARDE.REPRISE).toEqual([]);
    for (const de of ETATS_GARDE) {
      expect(transitionGardeAutorisee(de, "RECUE")).toBe(false);
    }
  });
  it("seules RECUE→GARDEE|REPRISE et GARDEE→RESERVEE|REPRISE existent", () => {
    expect(TRANSITIONS_GARDE.RECUE).toEqual(["GARDEE", "REPRISE"]);
    expect(TRANSITIONS_GARDE.GARDEE).toEqual(["RESERVEE", "REPRISE"]);
  });
});

describe("changerEtatGarde", () => {
  it("pose l'offre, puis l'acceptation écrit la date et l'issue", async () => {
    expect(
      await changerEtatGarde(
        "d1",
        "GARDEE",
        { gardeJusquAt: LIMITE, promesseClientAt: PROMESSE },
        db(),
      ),
    ).toEqual({ ok: true, etat: "GARDEE" });
    expect(h.ligne?.regime).toBe("garde_v3");
    expect(
      await changerEtatGarde(
        "d1",
        "RESERVEE",
        { rappelPersonneAt: T0, rappelPersonneIssue: ISSUE_ACCEPTEE },
        db(),
      ),
    ).toEqual({ ok: true, etat: "RESERVEE" });
    expect(h.ligne?.rappelPersonneIssue).toBe(ISSUE_ACCEPTEE);
  });

  it("l'acceptation exige l'issue « acceptee » : refus sinon, rien d'écrit", async () => {
    h.ligne = { ...vide(), regime: "garde_v3", gardeJusquAt: LIMITE };
    const r = await changerEtatGarde(
      "d1",
      "RESERVEE",
      { rappelPersonneAt: T0, rappelPersonneIssue: "message_laisse" },
      db(),
    );
    expect(r).toEqual({ ok: false, motif: "champs_invalides" });
    expect(h.ecrit).toHaveLength(0);
  });

  it("offre caduque : REPRISE avec le motif de la liste ; un autre motif est refusé", async () => {
    h.ligne = { ...vide(), regime: "garde_v3", gardeJusquAt: LIMITE };
    expect(
      await changerEtatGarde(
        "d1",
        "REPRISE",
        { repriseAt: LIMITE, repriseMotif: "inconnu", reprisePar: "systeme" },
        db(),
      ),
    ).toEqual({ ok: false, motif: "champs_invalides" });
    expect(
      await changerEtatGarde(
        "d1",
        "REPRISE",
        { repriseAt: LIMITE, repriseMotif: MOTIF_OFFRE_CADUQUE, reprisePar: "systeme" },
        db(),
      ),
    ).toEqual({ ok: true, etat: "REPRISE" });
  });

  it("une offre caduque ne redevient jamais acceptée (pas de dérogation)", async () => {
    h.ligne = {
      ...vide(),
      regime: "garde_v3",
      gardeJusquAt: LIMITE,
      repriseAt: LIMITE,
      repriseMotif: MOTIF_OFFRE_CADUQUE,
    };
    expect(
      await changerEtatGarde(
        "d1",
        "RESERVEE",
        { rappelPersonneAt: T0, rappelPersonneIssue: ISSUE_ACCEPTEE },
        db(),
      ),
    ).toEqual({ ok: false, motif: "transition_interdite" });
  });

  it("deux écritures simultanées : une seule passe (verrou sur majAt)", async () => {
    h.ligne = { ...vide(), regime: "garde_v3", gardeJusquAt: LIMITE };
    const d = {
      teamMemberDemande: {
        findUnique: async () => ({ ...h.ligne! }),
        updateMany: async () => ({ count: 0 }),
      },
    } as never;
    expect(
      await changerEtatGarde(
        "d1",
        "RESERVEE",
        { rappelPersonneAt: T0, rappelPersonneIssue: ISSUE_ACCEPTEE },
        d,
      ),
    ).toEqual({ ok: false, motif: "concurrence" });
  });

  it("introuvable, et colonne absente : refus sans exception", async () => {
    h.ligne = null;
    expect(await changerEtatGarde("d1", "REPRISE", {}, db())).toEqual({
      ok: false,
      motif: "introuvable",
    });
    h.ligne = vide();
    h.erreur = Object.assign(new Error("absente"), { code: "P2022" });
    expect(await changerEtatGarde("d1", "GARDEE", {}, db())).toEqual({
      ok: false,
      motif: "indisponible",
    });
    expect(await lireGarde("d1", db())).toBeNull();
  });
});
