/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";

import {
  compterGardesAFaire,
  LIBELLES_EN_COURS,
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
    repriseAt: null,
    repriseMotif: null,
    rappelAxionAt: null,
    ...over,
  };
}

function base(demandes: unknown[], extra: Record<string, unknown> = {}) {
  const f = {
    demande: vi.fn(async () => demandes),
    sub: vi.fn(async () => [{ id: "s-x", companyName: "Atelier Test" }]),
    membre: vi.fn(async () => [{ id: "m1", firstName: "Marie", apporteurReseauId: "a1" }]),
    reservation: vi.fn(async () => []),
    presentation: vi.fn(async () => []),
    ...extra,
  };
  const db = {
    teamMemberDemande: { findMany: f.demande },
    submission: { findMany: f.sub },
    teamMember: { findMany: f.membre },
    presentationReservation: { findMany: f.reservation },
    presentationEntreprise: { findMany: f.presentation },
  } as never;
  return { f, db };
}

describe("suivi des offres de priorité, onglet « En cours »", () => {
  it("une demande de TEST reste listée mais ne gonfle pas les compteurs", async () => {
    const { db } = base(
      [
        demande("vrai", { gardeJusquAt: paris("2026-12-17T18:00"), submissionId: "s-vrai" }),
        demande("essai", { gardeJusquAt: paris("2026-12-17T18:00"), submissionId: "s-essai" }),
      ],
      {
        sub: vi.fn(async () => [
          {
            id: "s-vrai",
            companyName: "Atelier",
            contactName: "Marie Durand",
            contactEmail: "m@client.fr",
          },
          {
            id: "s-essai",
            companyName: "Atelier",
            contactName: "Prénom Fictif",
            contactEmail: "prenom.fictif@axion-ia.com",
          },
        ]),
      },
    );
    const r = await lireSuiviEnCours(NOW, db);
    expect(r.lignes).toHaveLength(2);
    expect(r.compteurs.offre).toBe(1);
  });

  it("un DOUBLON fermé n'est ni « prise en charge » ni compté (aucune prise en charge n'a été créée)", async () => {
    const { db } = base([
      demande("caduque", { repriseAt: paris("2026-12-17T13:00"), repriseMotif: "garde_echue" }),
      demande("doublon", {
        promesseClientAt: null,
        gardeJusquAt: paris("2026-12-17T13:00"),
        repriseAt: paris("2026-12-17T13:00"),
        repriseMotif: "garde_doublon_clos",
      }),
    ]);
    const r = await lireSuiviEnCours(NOW, db);
    expect(r.lignes.map((l) => l.id)).toEqual(["caduque"]);
    expect(r.compteurs.prise_en_charge).toBe(1);
  });

  it("classe chaque état, compte, et met les demandes prises en charge en tête", async () => {
    const { db } = base([
      demande("offre", { gardeJusquAt: paris("2026-12-17T18:00") }),
      demande("caduque", { repriseAt: paris("2026-12-17T13:00"), repriseMotif: "garde_echue" }),
      demande("acceptee", {
        rappelPersonneAt: paris("2026-12-17T11:05"),
        rappelPersonneIssue: "acceptee",
      }),
      // A3 : une demande acceptée un autre jour RESTE à traiter tant que la Société ne l'a pas appelée…
      demande("ancienne", {
        rappelPersonneAt: paris("2026-12-10T11:05"),
        rappelPersonneIssue: "acceptee",
      }),
      // …et en sort quand elle l'a appelée (acceptée un autre jour).
      demande("ancienne_traitee", {
        rappelPersonneAt: paris("2026-12-10T11:05"),
        rappelPersonneIssue: "acceptee",
        rappelAxionAt: paris("2026-12-10T15:00"),
      }),
    ]);
    const r = await lireSuiviEnCours(NOW, db);
    expect(r.lignes[0]!.id).toBe("caduque");
    expect(r.lignes[0]!.temps).toBe("depuis 1 h");
    expect(r.compteurs).toEqual({ prise_en_charge: 1, offre: 1, acceptee_jour: 2 });
    expect(r.lignes.find((l) => l.id === "offre")!.temps).toBe("dans 4 h");
    expect(r.lignes.map((l) => l.id)).toContain("ancienne");
    expect(r.lignes.map((l) => l.id)).not.toContain("ancienne_traitee");
  });

  it("offre caduque : classée « prise en charge par la Société », sans date déclarable ni dérogation", async () => {
    const { db, f } = base([
      demande("caduque", { repriseAt: paris("2026-12-17T13:00"), repriseMotif: "garde_echue" }),
    ]);
    const r = await lireSuiviEnCours(NOW, db);
    expect(r.lignes).toHaveLength(1);
    expect(r.lignes[0]!.categorie).toBe("prise_en_charge");
    expect(r.lignes[0]!.etat).toBe("REPRISE");
    // Aucune lecture de blocage ou d'absence, aucune trace de blocage dans la ligne rendue.
    expect(JSON.stringify(r)).not.toMatch(/bloqu|déclarable|declarable|dérogation|vérifi/i);
    expect(Object.keys(r.lignes[0]!)).not.toContain("bloquee");
    expect(f.demande).toHaveBeenCalledTimes(1);
  });

  it("une demande déjà appelée par nous n'est plus à suivre", async () => {
    const { db } = base([
      demande("appelee", {
        repriseAt: paris("2026-12-17T13:00"),
        repriseMotif: "garde_echue",
        rappelAxionAt: paris("2026-12-17T13:30"),
      }),
    ]);
    expect((await lireSuiviEnCours(NOW, db)).lignes).toHaveLength(0);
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

describe("suivi des offres de priorité, onglet « À venir »", () => {
  it("rappel 1 h avant, heure limite et réservation qui expire", async () => {
    const { db, f } = base([], {
      demande: vi.fn(async () => [
        {
          id: "g1",
          submissionId: "s-x",
          memberId: "m1",
          apporteurId: "a1",
          gardeJusquAt: paris("2026-12-17T18:00"),
          rappelGardeEnvoyeAt: null,
        },
      ]),
      reservation: vi.fn(async () => [
        { presentationId: "p1", reserveeJusquAt: paris("2026-12-24T10:00") },
      ]),
      presentation: vi.fn(async () => [
        { id: "p1", denomination: "Imprimerie Test", apporteurId: "a1" },
      ]),
    });
    const r = await lireSuiviAVenir(NOW, db);
    expect(r.compteurs).toEqual({ rappel_1h: 1, heure_limite: 1, reservation_expire: 1 });
    // Triées par date : le rappel de 17 h passe avant l'heure limite de 18 h.
    expect(r.lignes[0]!.type).toBe("rappel_1h");
    expect(r.lignes.find((l) => l.type === "heure_limite")!.detail).toBe(
      "sans acceptation : prise en charge par la Société",
    );
    expect(JSON.stringify(r)).not.toMatch(/bloqu|absence|essai|déclarable/i);
    expect(f.presentation).toHaveBeenCalledTimes(1);
  });

  it("table absente : onglet vide", async () => {
    const { db } = base([], {
      reservation: vi.fn(async () => {
        throw Object.assign(new Error("x"), { code: "P2021" });
      }),
    });
    expect((await lireSuiviAVenir(NOW, db)).lignes).toEqual([]);
  });
});

const SANS_TEST = { submission: { findMany: async () => [] } };
const lignesSub = (n: number) => Array.from({ length: n }, (_, i) => ({ submissionId: `s${i}` }));

describe("compteur du menu", () => {
  it("compte les demandes prises en charge qui attendent notre appel", async () => {
    const findMany = vi.fn().mockResolvedValueOnce(lignesSub(3));
    const count = vi.fn(async () => 3);
    expect(
      await compterGardesAFaire({ teamMemberDemande: { findMany, count }, ...SANS_TEST } as never),
    ).toEqual({ aAppeler: 3 });
  });

  it("compte EXACT (count), sans plafond : 1 500 demandes donnent 1 500", async () => {
    const findMany = vi.fn().mockResolvedValueOnce(lignesSub(1000));
    const count = vi.fn(async () => 1500);
    expect(
      await compterGardesAFaire({ teamMemberDemande: { findMany, count }, ...SANS_TEST } as never),
    ).toEqual({ aAppeler: 1500 });
  });

  it("un DOUBLON fermé (garde_doublon_clos) n'est pas « à appeler » : exclu de la requête", async () => {
    const count = vi.fn(async (_a: unknown) => 0);
    const findMany = vi.fn(async () => []);
    await compterGardesAFaire({ teamMemberDemande: { findMany, count }, ...SANS_TEST } as never);
    const where = (count.mock.calls[0]![0] as { where: { OR: Array<Record<string, unknown>> } })
      .where;
    const reprise = where.OR.find((o) => "repriseAt" in o)!;
    expect(JSON.stringify(reprise)).toContain('"not":"garde_doublon_clos"');
  });

  it("ne compte pas une demande de TEST (rien n'est supprimé)", async () => {
    const findMany = vi.fn().mockResolvedValueOnce(lignesSub(3));
    const count = vi.fn(async () => 3);
    const submission = {
      findMany: async () => [
        { id: "s1", contactName: "Prénom Fictif", contactEmail: "prenom.fictif@axion-ia.com" },
        { id: "s2", contactName: "Marie Durand", contactEmail: "marie@client.fr" },
      ],
    };
    expect(
      await compterGardesAFaire({ teamMemberDemande: { findMany, count }, submission } as never),
    ).toEqual({ aAppeler: 2 });
  });
});

describe("A3 : la Société traite TOUTE demande acceptée", () => {
  it("la file « à traiter » compte les offres caduques ET les demandes acceptées non appelées", async () => {
    const compte = vi.fn(async (_a: unknown) => lignesSub(3));
    const r = await compterGardesAFaire({
      teamMemberDemande: { findMany: compte, count: async () => 3 },
      ...SANS_TEST,
    } as never);
    expect(r).toEqual({ aAppeler: 3 });
    const where = (compte.mock.calls[0]![0] as { where: Record<string, unknown> }).where;
    expect(where.rappelAxionAt).toBeNull();
    // Sans le second terme (acceptée), une demande prise sortirait du « à faire » de la Société.
    expect(JSON.stringify(where.OR)).toContain("rappelPersonneAt");
    expect(JSON.stringify(where.OR)).toContain("repriseAt");
  });

  it("le libellé dit qui fait quoi", () => {
    expect(LIBELLES_EN_COURS.acceptee_jour).toBe("Prise par l'apporteur, traitée par la Société");
  });
});
