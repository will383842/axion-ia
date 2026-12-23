/** L8 — l'équipe d'agents est lue dans la table `seo_equipe_depenses`, jamais dans les rapports. */
import { describe, expect, it, vi } from "vitest";

import {
  assemblerDepensesEquipe,
  assemblerJournalEquipe as assemblerBrut,
  lireDepenses,
  lireJournalEquipe,
  type LigneEquipeBrute,
} from "../depenses";
import { periodesDepenses } from "../periodes-paris";
import { lirePlafondsEquipe } from "../plafonds-equipe";

// Valeurs INVENTÉES pour les tests (aucun rapport avec les plafonds réels).
const PF = lirePlafondsEquipe({
  SEO_EQUIPE_PLAFOND_PASSAGE_USD: "12",
  SEO_EQUIPE_PLAFOND_JOUR_USD: "6",
  SEO_EQUIPE_PLAFOND_SEMAINE_USD: "25",
  SEO_EQUIPE_PLAFOND_MENSUEL_USD: "40",
});

const MAINTENANT = new Date("2026-12-09T12:00:00Z"); // mercredi 9 déc., 13 h Paris
const P = periodesDepenses(MAINTENANT);

const ligne = (o: Partial<LigneEquipeBrute> = {}): LigneEquipeBrute => ({
  id: "x1",
  compte: "A",
  mode: "secours",
  etat: "soldee",
  reserve: "250000", // 25,00 $
  cout: "112000", // 11,20 $
  coutDeclare: "112000",
  coutRecalcule: "112000",
  depassement: false,
  alerte: null,
  runId: "9001",
  reserveLe: "2026-12-09T08:00:00Z",
  soldeLe: "2026-12-09T09:00:00Z",
  ...o,
});

const assemblerJournalEquipe = (
  lignes: Parameters<typeof assemblerBrut>[0],
  p: Parameters<typeof assemblerBrut>[1],
  m: Date,
) => assemblerBrut(lignes, p, m, PF);

describe("assemblerJournalEquipe : plafonds non renseignés", () => {
  it("restants null, jamais 0 ni négatif, et consommé intact", () => {
    const j = assemblerBrut([ligne()], P, MAINTENANT, lirePlafondsEquipe({}));
    expect(j.restantMoisUnites).toBeNull();
    expect(j.restantSemaineUnites).toBeNull();
    expect(j.restantJourUnites).toBeNull();
    expect(j.moisUnites).toBe(112000);
  });
  it("valeur invalide, nulle ou négative = non renseignée", () => {
    for (const v of ["", "abc", "0", "-5", "1e3", "12 $"]) {
      expect(lirePlafondsEquipe({ SEO_EQUIPE_PLAFOND_MENSUEL_USD: v }).mensuel).toBeNull();
    }
    expect(lirePlafondsEquipe({ SEO_EQUIPE_PLAFOND_MENSUEL_USD: " 7.5 " }).mensuel).toBe(7.5);
  });
});

describe("assemblerJournalEquipe", () => {
  it("aucune ligne : aucun passage payé, restants = plafonds", () => {
    const j = assemblerJournalEquipe([], P, MAINTENANT);
    expect(j.aucunPassagePaye).toBe(true);
    expect(j.moisUnites).toBe(0);
    expect(j.restantMoisUnites).toBe(400000);
    expect(j.restantSemaineUnites).toBe(250000);
    expect(j.restantJourUnites).toBe(60000);
    expect(j.dernierPassage).toBeNull();
  });

  it("compte le coût réel des lignes soldées et le MAXIMUM des non soldées", () => {
    const j = assemblerJournalEquipe(
      [
        ligne(),
        ligne({
          id: "x2",
          compte: "B",
          etat: "reservee",
          cout: null,
          coutDeclare: null,
          coutRecalcule: null,
          soldeLe: null,
          reserve: "275000",
          reserveLe: "2026-12-09T05:00:00Z",
        }),
      ],
      P,
      MAINTENANT,
    );
    expect(j.moisUnites).toBe(112000 + 275000);
    expect(j.jourUnites).toBe(112000 + 275000);
    expect(j.nonSoldees).toHaveLength(1);
    expect(j.nonSoldees[0]).toMatchObject({ compte: "B", reserveUnites: 275000 });
    expect(j.nonSoldees[0]!.ageHeures).toBe(7); // 05:00 → 12:00
    expect(j.dernierPassage).toEqual({ unites: 112000, compte: "A" });
    expect(j.semaineUnites).toBe(112000 + 275000);
    expect(j.restantMoisUnites).toBe(400000 - 387000);
  });

  it("les périodes suivent l'heure de Paris : ligne d'hier hors jour, dans la semaine et le mois", () => {
    const j = assemblerJournalEquipe(
      [ligne({ reserveLe: "2026-12-08T10:00:00Z", soldeLe: "2026-12-08T11:00:00Z" })],
      P,
      MAINTENANT,
    );
    expect(j.jourUnites).toBe(0);
    expect(j.semaineUnites).toBe(112000);
    expect(j.moisUnites).toBe(112000);
  });

  it("semaine à cheval sur deux mois : la semaine est comptée même si le mois est vide", () => {
    const debutMois = new Date("2026-12-01T10:00:00Z");
    const j = assemblerJournalEquipe(
      [ligne({ reserveLe: "2026-11-30T10:00:00Z", soldeLe: "2026-11-30T11:00:00Z" })],
      periodesDepenses(debutMois),
      debutMois,
    );
    expect(j.semaineUnites).toBe(112000);
    expect(j.moisUnites).toBe(0);
    expect(j.restantSemaineUnites).toBe(250000 - 112000);
  });

  it("le forfait ne compte dans aucun plafond", () => {
    const j = assemblerJournalEquipe(
      [ligne({ compte: "forfait", cout: "0", reserve: "0", coutDeclare: "0" })],
      P,
      MAINTENANT,
    );
    expect(j.moisUnites).toBe(0);
    expect(j.aucunPassagePaye).toBe(true);
  });

  it("dépassement : montant et dépassement signalés ; restant jamais négatif", () => {
    const j = assemblerJournalEquipe(
      [
        ligne({
          reserve: "100000",
          cout: "311000",
          coutDeclare: "311000",
          coutRecalcule: "311000",
          depassement: true,
        }),
      ],
      P,
      MAINTENANT,
    );
    expect(j.depassements).toEqual([
      expect.objectContaining({ compte: "A", depassUnites: 211000, unites: 311000 }),
    ]);
    expect(j.restantJourUnites).toBe(0);
  });

  it("écart déclaré/recalculé > 5 % : « à vérifier »", () => {
    const j = assemblerJournalEquipe(
      [ligne({ coutDeclare: "100000", coutRecalcule: "110000", cout: "110000" })],
      P,
      MAINTENANT,
    );
    expect(j.aVerifier).toBe(1);
    const k = assemblerJournalEquipe(
      [ligne({ coutDeclare: "100000", coutRecalcule: "104000", cout: "104000" })],
      P,
      MAINTENANT,
    );
    expect(k.aVerifier).toBe(0);
    expect(j.moisUnites).toBe(110000);
  });

  it("par compte", () => {
    const j = assemblerJournalEquipe(
      [ligne(), ligne({ id: "x3", compte: "B", cout: "50000" })],
      P,
      MAINTENANT,
    );
    expect(j.parCompte.map((c) => [c.compte, c.moisUnites])).toEqual([
      ["A", 112000],
      ["B", 50000],
    ]);
  });
});

describe("assemblerJournalEquipe : réservations non soldées jamais perdues", () => {
  const reservee = (o: Partial<LigneEquipeBrute> = {}) =>
    ligne({
      id: "r1",
      etat: "reservee",
      cout: null,
      coutDeclare: null,
      coutRecalcule: null,
      soldeLe: null,
      reserve: "275000",
      ...o,
    });

  it("réservation à date illisible : signalée ET comptée au maximum dans le mois", () => {
    const j = assemblerJournalEquipe([reservee({ reserveLe: "pas-une-date" })], P, MAINTENANT);
    expect(j.nonSoldees).toHaveLength(1);
    expect(j.nonSoldees[0]).toMatchObject({ id: "r1", reserveUnites: 275000 });
    expect(j.moisUnites).toBe(275000);
    expect(j.aucunPassagePaye).toBe(false);
    // Les totaux concordent : le compte figure aussi dans parCompte, sans âge inventé.
    expect(j.parCompte.reduce((t, c) => t + c.moisUnites, 0)).toBe(j.moisUnites);
    expect(j.nonSoldees[0]!.ageHeures).toBeNull();
  });

  it("alerte « rapport et journal diffèrent » : une réservation du mois précédent ne la coupe pas", () => {
    const j = assemblerJournalEquipe(
      [reservee({ reserveLe: "2026-11-20T08:00:00Z" })],
      P,
      MAINTENANT,
    );
    const rapports = { moisUnites: j.moisUnites + 500000 } as never;
    expect(assemblerDepensesEquipe(j, rapports).rapportDiffere).toBe(true);
    const duMois = assemblerJournalEquipe([reservee()], P, MAINTENANT);
    expect(
      assemblerDepensesEquipe(duMois, { moisUnites: duMois.moisUnites + 500000 } as never)
        .rapportDiffere,
    ).toBe(false);
  });

  it("réservation du mois précédent jamais soldée : signalée avec son âge", () => {
    const j = assemblerJournalEquipe(
      [reservee({ reserveLe: "2026-11-20T08:00:00Z" })],
      P,
      MAINTENANT,
    );
    expect(j.nonSoldees).toHaveLength(1);
    expect(j.nonSoldees[0]!.ageHeures).toBeGreaterThan(24 * 18);
  });

  it("la lecture SQL ne coupe pas les réservations anciennes (etat reservee gardé hors fenêtre)", async () => {
    const db = { $queryRaw: vi.fn().mockResolvedValue([]) };
    await lireJournalEquipe(db as never, MAINTENANT);
    const requete = db.$queryRaw.mock.calls[0]![0] as { strings?: string[]; sql?: string };
    const texte = (requete.strings ?? [requete.sql ?? ""]).join(" ");
    expect(texte).toMatch(/etat\s*=\s*'reservee'/);
  });
});

describe("lireJournalEquipe", () => {
  it("table absente ou panne : null (indisponible), jamais 0", async () => {
    const db = {
      $queryRaw: vi.fn().mockRejectedValue(Object.assign(new Error("x"), { code: "P2010" })),
    };
    expect(await lireJournalEquipe(db as never, MAINTENANT)).toBeNull();
  });
  it("plus de 2 000 lignes : null (total tronqué = trop bas), jamais un faux total", async () => {
    const db = {
      $queryRaw: vi.fn().mockResolvedValue(Array.from({ length: 2001 }, () => ligne())),
    };
    expect(await lireJournalEquipe(db as never, MAINTENANT)).toBeNull();
  });
  it("lit les lignes brutes et assemble", async () => {
    const db = { $queryRaw: vi.fn().mockResolvedValue([ligne()]) };
    const j = await lireJournalEquipe(db as never, MAINTENANT);
    expect(j).not.toBeNull();
    expect(j?.moisUnites).toBe(112000);
    expect(j?.jourUnites).toBe(112000);
    expect(j?.parCompte).toEqual([{ compte: "A", moisUnites: 112000, passages: 1 }]);
    expect(db.$queryRaw).toHaveBeenCalledTimes(1);
  });
});

describe("lireDepenses : chaque bloc échoue seul", () => {
  it("journal équipe illisible : equipe.journal null, les autres blocs vivants", async () => {
    const db = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([]) // journal des appels
        .mockRejectedValue(new Error("table absente")),
      contentGenConfig: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
      },
    };
    const r = await lireDepenses(db as never, MAINTENANT);
    expect(r.journal).not.toBeNull();
    expect(r.journal?.total).toEqual({ sept: 0, semaine: 0, mois: 0 });
    expect(r.equipe).toBeDefined();
    expect(r.equipe.journal).toBeNull();
    expect(r.equipe.rapportDiffere).toBe(false);
  });
});
