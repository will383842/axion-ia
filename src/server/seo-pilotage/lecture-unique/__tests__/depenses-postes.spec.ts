import { describe, it, expect, vi } from "vitest";
import {
  POSTES,
  assemblerRapportsEquipe,
  assemblerDepensesJournal,
  formaterDollars,
  lireDepenses,
  lireDepensesJournal,
  type LigneBruteDepenses,
} from "../depenses";
import { periodesDepenses } from "../periodes-paris";

const P = periodesDepenses(new Date("2026-12-09T12:00:00Z"));
const l = (
  o: Partial<LigneBruteDepenses> & { poste: string; provider: string },
): LigneBruteDepenses => ({
  sept: 0,
  semaine: 0,
  mois: 0,
  sansPrix: 0,
  ...o,
});

describe("assemblerDepensesJournal", () => {
  it("zéro : aucune ligne = tous les postes à 0, total 0 (la lecture a réussi)", () => {
    const j = assemblerDepensesJournal([], P);
    expect(j.postes.map((p) => p.cle)).toEqual(POSTES.map((p) => p.cle));
    expect(j.total).toEqual({ sept: 0, semaine: 0, mois: 0 });
    expect(j.parFournisseur).toEqual([]);
    expect(j.lignesSansPrix).toBe(0);
  });

  it("les appels sans prix sont listés par fournisseur et modèle, sans montant inventé", () => {
    const j = assemblerDepensesJournal(
      [
        l({ poste: "visio", provider: "openai", model: "modele-x", sansPrix: "2" }),
        l({ poste: "generation", provider: "openai", model: "modele-x", sansPrix: "1" }),
        l({ poste: "generation", provider: "anthropic", model: "modele-y", sansPrix: "0" }),
      ],
      P,
    );
    expect(j.modelesSansPrix).toEqual([{ provider: "openai", model: "modele-x", appels: 3 }]);
    expect(j.total.mois).toBe(0);
  });

  it("plusieurs comptes : total = Σ postes = Σ fournisseurs, en entiers exacts", () => {
    const j = assemblerDepensesJournal(
      [
        l({ poste: "visio", provider: "openai", sept: "12345", semaine: "12345", mois: "50000" }),
        l({ poste: "panel_ia", provider: "anthropic", sept: "1", semaine: "1", mois: "3" }),
        l({ poste: "generation", provider: "anthropic", sept: "2", semaine: "2", mois: "4" }),
        l({ poste: "generation", provider: "openai", sept: "7", semaine: "0", mois: "7" }),
      ],
      P,
    );
    expect(j.total).toEqual({ sept: 12345 + 1 + 2 + 7, semaine: 12348, mois: 50014 });
    const sommeFournisseurs = j.parFournisseur.reduce((t, f) => t + f.mois, 0);
    expect(sommeFournisseurs).toBe(j.total.mois);
    expect(j.parFournisseur.map((f) => f.provider)).toEqual(["anthropic", "openai"]);
    expect(j.postes.find((p) => p.cle === "generation")!.mois).toBe(11);
  });

  it("un poste inconnu retombe dans « autres » : aucun montant ne se perd", () => {
    const j = assemblerDepensesJournal(
      [l({ poste: "nouveau", provider: "openai", mois: "900" })],
      P,
    );
    expect(j.postes.find((p) => p.cle === "autres")!.mois).toBe(900);
    expect(j.total.mois).toBe(900);
  });

  it("prix inconnu : les lignes à 0 $ avec des jetons sont comptées, pas masquées", () => {
    const j = assemblerDepensesJournal(
      [
        l({ poste: "generation", provider: "anthropic", sansPrix: "3" }),
        l({ poste: "visio", provider: "openai", sansPrix: 2 }),
      ],
      P,
    );
    expect(j.lignesSansPrix).toBe(5);
    expect(j.postes.find((p) => p.cle === "visio")!.lignesSansPrix).toBe(2);
    expect(j.total.mois).toBe(0);
  });

  it("valeurs nulles ou illisibles = 0 sans planter", () => {
    const j = assemblerDepensesJournal(
      [l({ poste: "visio", provider: "openai", sept: null, mois: "abc" })],
      P,
    );
    expect(j.total).toEqual({ sept: 0, semaine: 0, mois: 0 });
  });
});

describe("lireDepensesJournal", () => {
  it("une seule requête ; une panne remonte (jamais 0 $)", async () => {
    const $queryRaw = vi.fn().mockRejectedValue(new Error("db"));
    await expect(lireDepensesJournal({ $queryRaw } as never, new Date())).rejects.toThrow("db");
    expect($queryRaw).toHaveBeenCalledTimes(1);
  });

  it("assemble la réponse de la base", async () => {
    const $queryRaw = vi
      .fn()
      .mockResolvedValue([l({ poste: "pilotage", provider: "anthropic", mois: "250" })]);
    const j = await lireDepensesJournal({ $queryRaw } as never, new Date("2026-12-09T12:00:00Z"));
    expect(j.total.mois).toBe(250);
  });
});

describe("lireDepenses", () => {
  it("journal en panne → null (« indisponible »), l'équipe reste lue", async () => {
    const db = {
      $queryRaw: vi.fn().mockRejectedValue(new Error("db")),
      contentGenConfig: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const r = await lireDepenses(db as never, new Date("2026-12-09T12:00:00Z"));
    expect(r.journal).toBeNull();
    expect(r.equipe).not.toBeNull();
  });
});

describe("assemblerRapportsEquipe (rapports de l'équipe, information seulement)", () => {
  const debutMois = new Date("2026-11-30T23:00:00Z");
  it("somme par semaine et sur le mois, en entiers", () => {
    const e = assemblerRapportsEquipe(
      [
        { semaine: "2026-W50", recuLe: "2026-12-07T08:00:00Z", coutUsd: 10.12345 },
        { semaine: "2026-W50", recuLe: "2026-12-08T08:00:00Z", coutUsd: 0.5 },
        { semaine: "2026-W48", recuLe: "2026-11-23T08:00:00Z", coutUsd: 4 },
      ],
      debutMois,
    );
    expect(e.semaines.map((s) => s.semaine)).toEqual(["2026-W50", "2026-W48"]);
    expect(e.semaines[0]!.unites).toBe(101235 + 5000);
    expect(e.moisUnites).toBe(106235);
  });
  it("coût non indiqué = incomplet (null), jamais 0", () => {
    const e = assemblerRapportsEquipe(
      [
        { semaine: "2026-W50", recuLe: "2026-12-07T08:00:00Z", coutUsd: 3 },
        { semaine: "2026-W50", recuLe: "2026-12-08T08:00:00Z", coutUsd: null },
      ],
      debutMois,
    );
    expect(e.semaines[0]!.unites).toBeNull();
    expect(e.moisUnites).toBeNull();
  });
  it("aucun rapport : mois à 0 connu, aucune semaine", () => {
    const e = assemblerRapportsEquipe([], debutMois);
    expect(e.semaines).toEqual([]);
    expect(e.moisUnites).toBe(0);
  });
});

describe("formaterDollars", () => {
  it("arrondit au cent, moitié vers le haut", () => {
    expect(formaterDollars(0)).toBe("0,00 $");
    expect(formaterDollars(49)).toBe("0,00 $");
    expect(formaterDollars(50)).toBe("0,01 $");
    expect(formaterDollars(12345)).toBe("1,23 $");
    expect(formaterDollars(12350)).toBe("1,24 $");
    expect(formaterDollars(1_000_000)).toBe("100,00 $");
  });
});

describe("poste « fiches des collaborateurs »", () => {
  it("existe à part : le coût des fiches ne se range plus sous « mises à jour d'articles »", () => {
    const cles = POSTES.map((p) => p.cle);
    expect(cles).toContain("equipe_fiches");
    const j = assemblerDepensesJournal(
      [l({ poste: "equipe_fiches", provider: "anthropic", sept: "5", semaine: "5", mois: "5" })],
      P,
    );
    expect(j.postes.find((p) => p.cle === "equipe_fiches")?.mois).toBe(5);
    expect(j.postes.find((p) => p.cle === "equipe_maj")?.mois).toBe(0);
  });
});
