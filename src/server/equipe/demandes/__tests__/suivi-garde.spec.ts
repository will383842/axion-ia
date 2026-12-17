/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";

import {
  compterGardesAFaire,
  lireSuiviAVenir,
  lireSuiviEnCours,
} from "@/server/equipe/demandes/suivi-garde";

const paris = (l: string) => new Date(`${l}:00+01:00`);
const NOW = paris("2026-12-17T14:00");

function demande(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    submissionId: `s-${id}`,
    memberId: "m1",
    apporteurId: "a1",
    creeAt: paris("2026-12-17T09:00"),
    majAt: paris("2026-12-17T09:00"),
    regime: "garde_v3",
    gardeJusquAt: null,
    promesseClientAt: paris("2026-12-18T12:00"),
    rappelPersonneAt: null,
    rappelPersonneIssue: null,
    secondEssaiAvantAt: null,
    secondEssaiAt: null,
    secondEssaiIssue: null,
    repriseAt: null,
    repriseMotif: null,
    verification: null,
    derogationAt: null,
    rappelAxionAt: null,
    ...over,
  };
}

function base(demandes: unknown[], extra: Record<string, unknown> = {}) {
  const f = {
    demande: vi.fn(async () => demandes),
    sub: vi.fn(async () => [{ id: "s-x", companyName: "Atelier Test" }]),
    membre: vi.fn(async () => [{ id: "m1", firstName: "Marie", apporteurReseauId: "a1" }]),
    blocage: vi.fn(async () => []),
    indispo: vi.fn(async () => []),
    reservation: vi.fn(async () => []),
    presentation: vi.fn(async () => []),
    ...extra,
  };
  const db = {
    teamMemberDemande: { findMany: f.demande },
    submission: { findMany: f.sub },
    teamMember: { findMany: f.membre },
    apporteurBlocageDeclaration: { findMany: f.blocage },
    apporteurIndisponibilite: { findMany: f.indispo },
    presentationReservation: { findMany: f.reservation },
    presentationEntreprise: { findMany: f.presentation },
  } as never;
  return { f, db };
}

describe("suivi des gardes, onglet « En cours » [L7]", () => {
  it("classe chaque état, compte, et met « À appeler par nous » en tête", async () => {
    const { db } = base([
      demande("gardee", { gardeJusquAt: paris("2026-12-17T18:00") }),
      demande("reprise", { repriseAt: paris("2026-12-17T13:00"), repriseMotif: "garde_echue" }),
      demande("verif", {
        rappelPersonneAt: paris("2026-12-17T10:00"),
        rappelPersonneIssue: "joint",
        verification: "a_verifier",
      }),
      demande("essai", {
        rappelPersonneAt: paris("2026-12-17T10:00"),
        rappelPersonneIssue: "message_laisse",
        secondEssaiIssue: "pas_joint",
      }),
      demande("reservee", {
        rappelPersonneAt: paris("2026-12-17T11:05"),
        rappelPersonneIssue: "joint",
      }),
      demande("ancienne", {
        rappelPersonneAt: paris("2026-12-10T11:05"),
        rappelPersonneIssue: "joint",
      }),
    ]);
    const r = await lireSuiviEnCours(NOW, db);
    expect(r.lignes[0]!.id).toBe("reprise");
    expect(r.lignes[0]!.temps).toBe("passé de 1 h");
    expect(r.compteurs).toEqual({
      a_appeler: 1,
      a_verifier: 1,
      essayons: 1,
      gardee: 1,
      reservee_jour: 1,
    });
    expect(r.lignes.find((l) => l.id === "gardee")!.temps).toBe("dans 4 h");
    expect(r.lignes.map((l) => l.id)).not.toContain("ancienne");
  });

  it("une demande déjà appelée par nous n'est plus « à appeler »", async () => {
    const { db } = base([
      demande("appelee", {
        repriseAt: paris("2026-12-17T13:00"),
        repriseMotif: "garde_echue",
        rappelAxionAt: paris("2026-12-17T13:30"),
      }),
    ]);
    expect((await lireSuiviEnCours(NOW, db)).lignes).toHaveLength(0);
  });

  it("« Nous essayons aussi » : une demande déjà appelée par nous (rappelAxionAt) n'y figure plus", async () => {
    const essai = {
      rappelPersonneAt: paris("2026-12-17T10:00"),
      rappelPersonneIssue: "message_laisse",
      secondEssaiIssue: "pas_joint",
    };
    const { db } = base([
      demande("essai-ouvert", essai),
      demande("essai-appelee", { ...essai, rappelAxionAt: paris("2026-12-17T13:30") }),
    ]);
    const r = await lireSuiviEnCours(NOW, db);
    expect(r.lignes.map((l) => l.id)).toEqual(["essai-ouvert"]);
    expect(r.compteurs.essayons).toBe(1);
  });

  it("pas de N+1 : une requête par table, quel que soit le nombre de demandes", async () => {
    const lignes = Array.from({ length: 40 }, (_, i) =>
      demande(`d${i}`, { gardeJusquAt: paris("2026-12-17T18:00"), memberId: `m${i % 3}` }),
    );
    const { db, f } = base(lignes);
    await lireSuiviEnCours(NOW, db);
    expect(f.demande).toHaveBeenCalledTimes(1);
    expect(f.sub).toHaveBeenCalledTimes(1);
    expect(f.membre).toHaveBeenCalledTimes(1);
    expect(f.blocage).toHaveBeenCalledTimes(1);
  });

  it("ne lit que le régime garde", async () => {
    const { db, f } = base([]);
    await lireSuiviEnCours(NOW, db);
    const arg = (f.demande.mock.calls as unknown as Array<[{ where: { regime: string } }]>)[0]![0];
    expect(arg.where.regime).toBe("garde_v3");
  });

  it("colonne absente (P2022) : onglet vide, sans exception", async () => {
    const { db } = base([], {
      demande: vi.fn(async () => {
        throw Object.assign(new Error("x"), { code: "P2022" });
      }),
    });
    expect((await lireSuiviEnCours(NOW, db)).lignes).toEqual([]);
  });

  it("ne rend ni téléphone ni e-mail : seulement entreprise, prénom de page, identifiant", async () => {
    const { db } = base([
      demande("d", { gardeJusquAt: paris("2026-12-17T18:00"), submissionId: "s-x" }),
    ]);
    const r = await lireSuiviEnCours(NOW, db);
    expect(Object.keys(r.lignes[0]!).sort()).toEqual(
      [
        "apporteur",
        "apporteurId",
        "avancement",
        "bloquee",
        "categorie",
        "entreprise",
        "etat",
        "id",
        "promesse",
        "temps",
        "tri",
      ].sort(),
    );
  });
});

describe("suivi des gardes, onglet « À venir » [L7]", () => {
  it("rappel 1 h avant, heure limite, 2e essai, blocage, réservation et absence", async () => {
    const { db, f } = base([], {
      demande: vi
        .fn()
        .mockResolvedValueOnce([
          {
            id: "g1",
            submissionId: "s-x",
            memberId: "m1",
            apporteurId: "a1",
            gardeJusquAt: paris("2026-12-17T18:00"),
            rappelGardeEnvoyeAt: null,
          },
        ])
        .mockResolvedValueOnce([
          {
            id: "e1",
            submissionId: "s-x",
            memberId: "m1",
            apporteurId: "a1",
            secondEssaiAvantAt: paris("2026-12-18T18:00"),
            clientCreneau: "2026-12-19_matin",
          },
        ])
        .mockResolvedValue([{ id: "d9", submissionId: "s-x" }]),
      blocage: vi.fn(async () => [
        { demandeId: "d9", apporteurId: "a1", finAt: paris("2026-12-21T10:00") },
      ]),
      reservation: vi.fn(async () => [
        { presentationId: "p1", reserveeJusquAt: paris("2026-12-24T10:00") },
      ]),
      presentation: vi.fn(async () => [
        { id: "p1", denomination: "Imprimerie Test", apporteurId: "a1" },
      ]),
      indispo: vi.fn(async () => [
        {
          id: "i1",
          apporteurId: "a1",
          debutJour: new Date("2027-01-04T00:00:00Z"),
          finJour: new Date("2027-01-15T00:00:00Z"),
        },
      ]),
    });
    const r = await lireSuiviAVenir(NOW, db);
    expect(r.compteurs).toEqual({
      rappel_1h: 1,
      heure_limite: 1,
      second_essai: 1,
      reservation_expire: 1,
      blocage_fin: 1,
      absence: 1,
    });
    // Triées par date : le rappel de 17 h passe avant l'heure limite de 18 h.
    expect(r.lignes[0]!.type).toBe("rappel_1h");
    expect(r.lignes.at(-1)!.type).toBe("absence");
    expect(r.lignes.find((l) => l.type === "absence")!.detail).toBe(
      "du 04/01 au 15/01 : demandes à nous",
    );
    // Cinq lectures principales en parallèle, puis 2 lectures groupées + 1 d'identités : borné, pas par ligne.
    expect(f.presentation).toHaveBeenCalledTimes(1);
  });

  it("table absente : onglet vide", async () => {
    const { db } = base([], {
      blocage: vi.fn(async () => {
        throw Object.assign(new Error("x"), { code: "P2021" });
      }),
    });
    expect((await lireSuiviAVenir(NOW, db)).lignes).toEqual([]);
  });
});

describe("compteur du menu [L7]", () => {
  it("compte « à appeler » et « à vérifier »", async () => {
    const count = vi.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(2);
    expect(await compterGardesAFaire({ teamMemberDemande: { count } } as never)).toEqual({
      aAppeler: 3,
      aVerifier: 2,
    });
  });
});
