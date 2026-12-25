// @vitest-environment node

/**
 * Lot D (M11) — l'ÉCRITURE de l'indemnité d'annulation, sur décision de
 * l'administrateur : verrous de période (mois de l'annulation) puis du
 * formateur, puis `ecrireIndemniteAnnulation` (idempotente : « déjà écrite »).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const missionFindUnique = vi.fn();
const missionFindMany = vi.fn();
const lignesFindMany = vi.fn();
const transitionFindFirst = vi.fn();
const tx = {
  $executeRawUnsafe: vi.fn(),
  // Relus sous le verrou : le marqueur et la ligne.
  missionFormateur: { findUnique: (...a: unknown[]) => missionFindUnique(...a) },
  trainerFeeLine: { findFirst: vi.fn(async () => null) },
};
const transaction = vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
const ecrire = vi.fn();
const verrous = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    missionFormateur: {
      findUnique: (...a: unknown[]) => missionFindUnique(...a),
      findMany: (...a: unknown[]) => missionFindMany(...a),
    },
    trainerFeeLine: { findMany: (...a: unknown[]) => lignesFindMany(...a) },
    formationTransition: { findFirst: (...a: unknown[]) => transitionFindFirst(...a) },
    sessionFormateurRetire: { findFirst: vi.fn(async () => null) },
    $transaction: (...a: unknown[]) => transaction(...(a as [never])),
  },
}));
vi.mock("../corrections-mission", () => ({
  ecrireIndemniteAnnulation: (...a: unknown[]) => ecrire(...a),
}));
vi.mock("@/server/qualiopi/remuneration/verrou-remuneration", () => ({
  prendreVerrousRemuneration: (...a: unknown[]) => verrous(...a),
  DELAIS_TRANSACTION_SOUS_VERROU_REMUNERATION: {},
}));
vi.mock("../../moteur-mission", () => ({
  MOTIF_FERMEE_LETTRE_SIGNEE: "MOTIF",
  MOTIF_INDEMNITE_A_DECIDER: "A_DECIDER",
}));

import { ecrireIndemniteDecidee, lireMissionsAIndemniser } from "../indemnite-annulation-base";

const M = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const T = "22222222-2222-4222-8222-222222222222";
const S = "33333333-3333-4333-8333-333333333333";

function mission(over: Record<string, unknown> = {}) {
  return {
    id: M,
    trainerId: T,
    sessionId: S,
    tarifHtCents: 60_000,
    regimeTvaFige: "assujetti_20",
    lettreBlocageMotif: "MOTIF",
    session: {
      jours: [
        {
          date: new Date("2026-11-16T00:00:00Z"),
          heureDebut: "09:00",
          heureFin: "17:00",
          trainerId: null,
        },
        {
          date: new Date("2026-11-17T00:00:00Z"),
          heureDebut: "09:00",
          heureFin: "12:30",
          trainerId: T,
        },
        {
          date: new Date("2026-11-18T00:00:00Z"),
          heureDebut: "09:00",
          heureFin: "17:00",
          trainerId: "autre",
        },
      ],
    },
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  missionFindUnique.mockResolvedValue(mission());
  ecrire.mockResolvedValue("ecrite");
  // Journées désignées à un autre formateur : la lecture des désistés.
  missionFindMany.mockResolvedValue([]);
  lignesFindMany.mockResolvedValue([]);
  transitionFindFirst.mockResolvedValue(null);
  transaction.mockImplementation(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
});

const decision = { missionId: M, annuleeA: new Date("2026-11-14T08:00:00Z"), parAxion: true };

describe("ecrireIndemniteDecidee", () => {
  it("due : verrous du mois de l'annulation puis du formateur, puis écriture (contre-calcul 450 € HT)", async () => {
    expect(await ecrireIndemniteDecidee(decision)).toEqual({
      issue: "ecrite",
      montantHtCents: 45_000,
      totalTtcCents: 54_000,
    });
    expect(verrous).toHaveBeenCalledWith(tx, {
      periodes: [{ year: 2026, month: 11 }],
      trainerIds: [T],
    });
    const e = ecrire.mock.calls[0]![1];
    expect(e).toMatchObject({
      trainerId: T,
      sessionId: S,
      regimeTva: "assujetti_20",
      tarifJourneeHtCents: 60_000,
    });
    // Les journées d'un AUTRE formateur ne comptent pas (3 demi-journées, pas 5).
    expect(e.indemnite.montantHtCents).toBe(45_000);
  });

  it("montant vu à l'aperçu différent du montant recalculé : « aperçu périmé », aucune transaction", async () => {
    const r = await ecrireIndemniteDecidee({ ...decision, montantVuHtCents: 30_000 });
    expect(r.issue).toBe("apercu_perime");
    expect(transaction).not.toHaveBeenCalled();
  });

  it("montant vu identique (450 € HT) : écrit", async () => {
    const r = await ecrireIndemniteDecidee({ ...decision, montantVuHtCents: 45_000 });
    expect(r.issue).toBe("ecrite");
  });

  it("rejeu : « déjà écrite », rien de plus", async () => {
    ecrire.mockResolvedValue("deja_ecrite");
    expect((await ecrireIndemniteDecidee(decision)).issue).toBe("deja_ecrite");
  });

  it("non due (plus de 72 h, ou pas par Axion) : aucune transaction", async () => {
    expect(
      (await ecrireIndemniteDecidee({ ...decision, annuleeA: new Date("2026-11-01T08:00:00Z") }))
        .issue,
    ).toBe("non_due");
    expect((await ecrireIndemniteDecidee({ ...decision, parAxion: false })).issue).toBe("non_due");
    expect(transaction).not.toHaveBeenCalled();
  });

  it("🔴 C4 — instant saisi AVANT une demi-journée contresignée par CE formateur : refus, aucune transaction", async () => {
    missionFindUnique.mockResolvedValue(
      mission({
        session: {
          ...mission().session,
          emargementContresignatures: [
            { trainerId: T, date: new Date("2026-11-16T00:00:00Z"), demiJournee: "matin" },
          ],
        },
      }),
    );
    const r = await ecrireIndemniteDecidee({ ...decision, montantVuHtCents: 0 });
    expect(r.issue).toBe("instant_anterieur_signature");
    expect(transaction).not.toHaveBeenCalled();
    // La requête lit les contresignatures non révoquées.
    const select = missionFindUnique.mock.calls[0]![0].select;
    expect(select.session.select.emargementContresignatures.where).toEqual({ revokedAt: null });
  });

  it("C4 — la signature d'un AUTRE formateur ne bloque pas (450 € HT écrits)", async () => {
    missionFindUnique.mockResolvedValue(
      mission({
        session: {
          ...mission().session,
          emargementContresignatures: [
            { trainerId: "autre", date: new Date("2026-11-16T00:00:00Z"), demiJournee: "matin" },
          ],
        },
      }),
    );
    expect(await ecrireIndemniteDecidee(decision)).toEqual({
      issue: "ecrite",
      montantHtCents: 45_000,
      totalTtcCents: 54_000,
    });
  });

  it("mission sans décision ouverte : refus", async () => {
    missionFindUnique.mockResolvedValueOnce(mission({ lettreBlocageMotif: null }));
    expect((await ecrireIndemniteDecidee(decision)).issue).toBe("refusee");
    missionFindUnique.mockResolvedValueOnce(null);
    expect((await ecrireIndemniteDecidee(decision)).issue).toBe("refusee");
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe("L8-5 — missions fermées à décider", () => {
  const liste = (over: Record<string, unknown> = {}) => ({
    ...mission({ lettreBlocageMotif: "A_DECIDER" }),
    statut: "acceptee",
    reponduAt: new Date("2026-11-01T08:00:00Z"),
    accordHorsOutilAt: null,
    lettreBlocageNotifieAt: new Date("2026-11-15T07:25:00Z"),
    trainer: { prenom: "Marie", nom: "Dupont" },
    session: {
      ...mission().session,
      numero: "S-1",
      titreSession: "IA",
      statut: "annulee",
      formateurPrincipalId: T,
      dateDebut: new Date("2026-11-16T00:00:00Z"),
      sessionFormateurs: [{ trainerId: T }],
    },
    ...over,
  });

  it("le nouveau marqueur se décide aussi (450 € HT écrits)", async () => {
    missionFindUnique.mockResolvedValue(mission({ lettreBlocageMotif: "A_DECIDER" }));
    expect((await ecrireIndemniteDecidee(decision)).issue).toBe("ecrite");
  });

  it("tarif ou régime de TVA non figé : « à la main », aucune écriture", async () => {
    for (const over of [{ tarifHtCents: null }, { regimeTvaFige: null }]) {
      missionFindUnique.mockResolvedValueOnce(mission(over));
      expect((await ecrireIndemniteDecidee(decision)).issue).toBe("a_la_main");
    }
    expect(transaction).not.toHaveBeenCalled();
  });

  it("formateur retiré de la session : ses journées sans formateur désigné comptent", async () => {
    missionFindUnique.mockResolvedValue(
      mission({ session: { ...mission().session, sessionFormateurs: [{ trainerId: "autre" }] } }),
    );
    expect(await ecrireIndemniteDecidee(decision)).toMatchObject({ montantHtCents: 45_000 });
  });

  it("l'instant proposé est celui de la transition, pas l'heure du passage", async () => {
    missionFindMany.mockResolvedValue([liste()]);
    transitionFindFirst.mockResolvedValue({ createdAt: new Date("2026-11-14T17:30:00Z") });
    const [m] = await lireMissionsAIndemniser();
    expect(m).toMatchObject({
      annuleeAProposee: new Date("2026-11-14T17:30:00Z"),
      aTraiterALaMain: false,
    });
    expect(missionFindMany.mock.calls[0]![0].where).toEqual({
      lettreBlocageMotif: { in: ["MOTIF", "A_DECIDER"] },
    });
  });

  it("instant introuvable : aucune proposition ; tarif non figé : signalé", async () => {
    missionFindMany.mockResolvedValue([liste({ tarifHtCents: null })]);
    const [m] = await lireMissionsAIndemniser();
    expect(m).toMatchObject({ annuleeAProposee: null, aTraiterALaMain: true });
  });
});
