import { describe, expect, it } from "vitest";
import {
  ageJours,
  decider,
  etatAdresse,
  motifDeLaCorrection,
  type EtatAdresse,
  type Suivi,
} from "../comparer";

const etats = (corrigees: number, presentes: number, inconnues = 0): EtatAdresse[] => [
  ...Array<EtatAdresse>(corrigees).fill("corrigee"),
  ...Array<EtatAdresse>(presentes).fill("motif_present"),
  ...Array<EtatAdresse>(inconnues).fill("inconnue"),
];
const le = (jour: string) => new Date(`${jour}T10:00:00Z`);

describe("V4-2 comparer : âge et état d'une adresse", () => {
  it("compte les jours entiers depuis la mise en ligne (jour de Paris)", () => {
    expect(ageJours("2026-12-01", le("2026-12-07"))).toBe(6);
    expect(ageJours("2026-12-01", le("2026-12-08"))).toBe(7);
    expect(ageJours("2026-12-10", le("2026-12-08"))).toBe(-2);
  });
  it("adresse sans inspection depuis la mise en ligne ⇒ « inconnue », jamais « corrigée »", () => {
    expect(etatAdresse(null, "redirection", "2026-12-01")).toBe("inconnue");
    expect(
      etatAdresse({ code: null, inspecteLe: "2026-12-20T00:00:00Z" }, "redirection", "2026-12-01"),
    ).toBe("inconnue");
    // inspection ANTÉRIEURE à la mise en ligne : elle ne dit rien de la correction
    expect(
      etatAdresse(
        { code: "indexe", inspecteLe: "2026-11-20T00:00:00Z" },
        "redirection",
        "2026-12-01",
      ),
    ).toBe("inconnue");
  });
  it("motif connu : disparu ⇒ corrigée, encore là ⇒ motif_present", () => {
    const apres = "2026-12-20T00:00:00Z";
    expect(etatAdresse({ code: "indexe", inspecteLe: apres }, "redirection", "2026-12-01")).toBe(
      "corrigee",
    );
    expect(
      etatAdresse({ code: "redirection", inspecteLe: apres }, "redirection", "2026-12-01"),
    ).toBe("motif_present");
  });
  it("motif non précisé : seule « indexée » vaut correction", () => {
    const apres = "2026-12-20T00:00:00Z";
    expect(etatAdresse({ code: "indexe", inspecteLe: apres }, null, "2026-12-01")).toBe("corrigee");
    expect(etatAdresse({ code: "noindex", inspecteLe: apres }, null, "2026-12-01")).toBe(
      "motif_present",
    );
  });
  it("le motif se déduit de l'action quand il n'est pas déclaré", () => {
    expect(motifDeLaCorrection("redirection_301", undefined)).toBe("redirection");
    expect(motifDeLaCorrection("url_deleted", undefined)).toBe("introuvable_404");
    expect(motifDeLaCorrection("corriger_liens", undefined)).toBeNull();
    expect(motifDeLaCorrection("redirection_301", "soft_404")).toBe("soft_404");
  });
});

describe("V4-2 comparer : décision", () => {
  const depuis = "2026-12-01";
  const base: Suivi = { depuis };

  it("J+6 ⇒ rien", () => {
    const r = decider(base, etats(14, 0), le("2026-12-07"));
    expect(r.suivi).toEqual(base);
    expect(r.etat).toBe("traitee");
  });
  it("J+7 ⇒ j7 écrit, une seule fois", () => {
    const r = decider(base, etats(10, 3, 1), le("2026-12-08"));
    expect(r.suivi.j7).toEqual({
      le: "2026-12-08",
      motifsRestants: 3,
      adressesCorrigees: 10,
    });
    expect(r.etat).toBe("traitee");
    const apres = decider(r.suivi, etats(14, 0), le("2026-12-12"));
    expect(apres.suivi.j7).toEqual(r.suivi.j7);
  });
  it("J+28, motif disparu sur 13/14 (92 %) ⇒ corrigee", () => {
    const r = decider(
      { depuis, j7: { le: "2026-12-08", motifsRestants: 1, adressesCorrigees: 13 } },
      etats(13, 1),
      le("2026-12-29"),
    );
    expect(r.etat).toBe("corrigee");
    expect(r.suivi.verdict).toBe("corrigee");
    expect(r.suivi.j28?.adressesCorrigees).toBe(13);
  });
  it("J+28, 12/14 ⇒ a_revoir", () => {
    const r = decider(base, etats(12, 2), le("2026-12-29"));
    expect(r.etat).toBe("a_revoir");
    expect(r.suivi.verdict).toBe("a_revoir");
  });
  it("J+28, adresses non inspectées qui décideraient : pas de verdict avant J+35", () => {
    const r = decider(base, etats(12, 0, 2), le("2026-12-29"));
    expect(r.etat).toBe("traitee");
    expect(r.suivi.verdict).toBeUndefined();
    expect(r.suivi.j28).toBeDefined();
    const tard = decider(r.suivi, etats(12, 0, 2), le("2027-01-05"));
    expect(tard.etat).toBe("a_revoir");
  });
  it("aucune adresse ⇒ jamais « corrigée »", () => {
    expect(decider(base, [], le("2026-12-29")).etat).toBe("traitee");
  });
  it("un verdict déjà rendu n'est jamais recalculé", () => {
    const deja: Suivi = { depuis, verdict: "a_revoir" };
    expect(decider(deja, etats(14, 0), le("2027-02-01")).suivi.verdict).toBe("a_revoir");
  });
});
