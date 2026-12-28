// @vitest-environment node
/** Espace client (ADR 0086, lot L7) : la date depuis laquelle une fiche est l'entreprise d'aujourd'hui. */
import { describe, expect, it } from "vitest";

import {
  passageDepuisTraces,
  REGLE_SANS_PIECE_DEPUIS,
  TRACE_SURE_DEPUIS,
  type TraceDeFiche,
} from "../lecture/passage";

const ANCIENNE = new Date("2026-05-01T00:00:00Z");
const RECENTE = new Date("2027-01-05T00:00:00Z");
const le = (jour: string) => new Date(`${jour}T10:00:00Z`);
const t = (action: string, jour: string, changes: unknown): TraceDeFiche => ({
  action: `qualiopi.client.${action}`,
  changes,
  createdAt: le(jour),
});
const depuis = (creee: Date, ...traces: TraceDeFiche[]) => {
  const p = passageDepuisTraces(creee, traces);
  return p.etat === "connu" ? p.emisDepuis : p.etat;
};

describe("sans aucune trace", () => {
  it("les deux dates de référence sont celles qui ont été relevées", () => {
    expect(REGLE_SANS_PIECE_DEPUIS.toISOString()).toBe("2026-11-19T00:00:00.000Z");
    expect(TRACE_SURE_DEPUIS.toISOString()).toBe("2026-12-27T20:00:00.000Z");
  });

  it("fiche ancienne : la date sûre, jamais `null`", () => {
    expect(depuis(ANCIENNE)).toEqual(REGLE_SANS_PIECE_DEPUIS);
    expect(depuis(new Date(TRACE_SURE_DEPUIS.getTime() - 1))).toEqual(REGLE_SANS_PIECE_DEPUIS);
  });

  it("fiche créée après la trace sûre : aucune borne", () => {
    expect(depuis(TRACE_SURE_DEPUIS)).toBeNull();
    expect(depuis(RECENTE, t("create", "2027-01-05", { type: "entreprise" }))).toBeNull();
  });
});

describe("changement de type", () => {
  const vers = (typeApres: unknown, jour: string) => t("type_change", jour, { typeApres });

  it("la date du dernier passage vers entreprise", () => {
    expect(depuis(ANCIENNE, vers("entreprise", "2026-12-01"))).toEqual(le("2026-12-01"));
    expect(
      depuis(
        RECENTE,
        vers("entreprise", "2027-02-01"),
        vers("particulier", "2027-02-10"),
        vers("entreprise", "2027-03-01"),
      ),
    ).toEqual(le("2027-03-01"));
  });

  it.each([["particulier"], [undefined], [null], [42]])(
    "dernière trace « %s » : incohérent",
    (type) => {
      expect(depuis(RECENTE, vers("entreprise", "2027-02-01"), vers(type, "2027-02-02"))).toBe(
        "incoherent",
      );
    },
  );

  it("charge illisible : incohérent", () => {
    expect(depuis(RECENTE, t("type_change", "2027-02-01", "?"))).toBe("incoherent");
  });

  it("fiche créée particulier, jamais passée au journal : incohérent", () => {
    expect(depuis(RECENTE, t("create", "2027-01-05", { type: "particulier" }))).toBe("incoherent");
  });

  it("aller-retour écrit par l'ancienne modification de fiche : il compte", () => {
    expect(
      depuis(
        ANCIENNE,
        t("update", "2026-11-20", { type: "particulier" }),
        t("update", "2026-11-25", { type: "entreprise" }),
        t("update", "2026-11-28", { type: "entreprise" }),
      ),
    ).toEqual(le("2026-11-25"));
  });

  it("une modification qui ne dit rien du type ne change rien", () => {
    expect(depuis(RECENTE, t("update", "2027-01-06", { notes: "x" }))).toBeNull();
  });
});

describe("SIREN remplacé", () => {
  it("la trace dédiée borne, sauf pour un premier SIREN posé", () => {
    const change = (sirenAvant: unknown) =>
      depuis(RECENTE, t("siren_change", "2027-02-01", { sirenAvant, sirenApres: "222222222" }));
    expect(change("111111111")).toEqual(le("2027-02-01"));
    expect(change(null)).toBeNull();
    // Illisible : comme un changement.
    expect(change(undefined)).toEqual(le("2027-02-01"));
  });

  it("SIREN vidé : borne aussi", () => {
    expect(
      depuis(
        RECENTE,
        t("siren_change", "2027-02-01", { sirenAvant: "111111111", sirenApres: null }),
      ),
    ).toEqual(le("2027-02-01"));
  });

  it("avant la trace dédiée : lisible quand la ligne précédente porte un autre SIREN", () => {
    expect(
      depuis(
        ANCIENNE,
        t("create", "2026-05-01", { siren: "111111111" }),
        t("update", "2026-12-01", { siren: "222222222" }),
        t("update", "2026-12-05", { siren: "222222222" }),
      ),
    ).toEqual(le("2026-12-01"));
  });

  it("la plus tardive des deux bornes gagne, dans les deux sens", () => {
    const type = (jour: string) => t("type_change", jour, { typeApres: "entreprise" });
    const siren = (jour: string) => t("siren_change", jour, { sirenAvant: "1", sirenApres: "2" });
    expect(depuis(RECENTE, type("2027-02-01"), siren("2027-03-01"))).toEqual(le("2027-03-01"));
    expect(depuis(RECENTE, siren("2027-02-01"), type("2027-03-01"))).toEqual(le("2027-03-01"));
    // Un vieux changement de SIREN n'avance pas la date sûre.
    expect(depuis(ANCIENNE, siren("2026-06-01"))).toEqual(REGLE_SANS_PIECE_DEPUIS);
  });
});
