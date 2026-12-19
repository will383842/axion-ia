/**
 * @vitest-environment node
 */
// Fondations de l'option d'appel : liste des états occupants (comparée à l'index en base), lecture, verrou, erreur d'unicité,
// relance 40P01, lectures par le client reçu. Aucune ligne `appel_v4` n'existe ; rien ne l'écrit.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

const global = vi.hoisted(() => ({ appels: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => {
  const piege = (nom: string) => ({
    findMany: async () => {
      global.appels.push(nom);
      return [];
    },
  });
  return {
    prisma: {
      presentationEntreprise: piege("global.presentationEntreprise"),
      presentationEtablissement: piege("global.presentationEtablissement"),
      presentationReservation: piege("global.presentationReservation"),
      priseEnChargeSociete: piege("global.priseEnChargeSociete"),
      teamMemberDemande: piege("global.teamMemberDemande"),
    },
  };
});

import {
  APPEL_ETATS_OCCUPANT,
  INDEX_UNE_OPTION_PAR_SIRET,
  causeUnicite,
  optionAppelOccupe,
  verrouillerDemande,
} from "../option-appel";
import { lireAutresOccupants, perimetreOccupe } from "../occupation";
import {
  ConflitSerialisationError,
  avecRelanceSerialisation,
  estConflitSerialisation,
} from "../serialisation";

describe("APPEL_ETATS_OCCUPANT", () => {
  it("égale la liste de l'index partiel unique de la migration déjà en base", () => {
    const sql = readFileSync(
      join(process.cwd(), "prisma/migrations/20261218100000_demandes_appel_reel/migration.sql"),
      "utf8",
    );
    const ligne = sql
      .split("\n")
      .find((l) => l.includes(INDEX_UNE_OPTION_PAR_SIRET) && l.includes("CREATE UNIQUE INDEX"));
    expect(ligne, "l'index partiel est introuvable dans la migration").toBeDefined();
    const dedans = /WHERE\s+"appel_etat"\s+IN\s*\(([^)]*)\)/.exec(ligne!);
    expect(dedans).not.toBeNull();
    const etats = [...dedans![1]!.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect([...etats].sort()).toEqual([...APPEL_ETATS_OCCUPANT].sort());
  });
});

const demandes = (lignes: Array<{ siret: string | null }>) => {
  const findMany = vi.fn(async () => lignes);
  return { db: { teamMemberDemande: { findMany } } as never, findMany };
};
const E = { siren: "552100554", siret: "55210055400011", maintenant: new Date() };

describe("optionAppelOccupe", () => {
  it("ne filtre PAS sur l'heure de fin : la requête n'en parle pas", async () => {
    const { db, findMany } = demandes([{ siret: E.siret }]);
    expect(await optionAppelOccupe(db, { ...E, saufApporteurId: "a1" })).toBe(true);
    const where = JSON.stringify(
      (findMany.mock.calls[0] as unknown as [{ where: unknown }])[0].where,
    );
    expect(where).not.toContain("appelJusquAt");
    expect(where).toContain('"repriseAt":null');
    expect(where).toContain('"regime":"appel_v4"');
    expect(where).toContain('"option","essai"');
  });
  it("un autre établissement du même SIREN ne bloque pas ; l'entreprise entière, si", async () => {
    const { db } = demandes([{ siret: "55210055400029" }]);
    expect(await optionAppelOccupe(db, E)).toBe(false);
    expect(await optionAppelOccupe(db, { ...E, siret: null })).toBe(true);
  });
  it("l'apporteur ignoré garde les lignes SANS apporteur (un vide n'est pas « le même »)", async () => {
    const { db, findMany } = demandes([]);
    await optionAppelOccupe(db, { ...E, saufApporteurId: "a1", saufDemandeId: "d1" });
    const where = (findMany.mock.calls[0] as unknown as [{ where: Record<string, unknown> }])[0]
      .where;
    expect(where["AND"]).toEqual([{ OR: [{ apporteurId: null }, { apporteurId: { not: "a1" } }] }]);
    expect(where["id"]).toEqual({ not: "d1" });
  });
  it("cherche par SIREN OU par SIRET commençant par le SIREN (ligne sans colonne siren)", async () => {
    const { db, findMany } = demandes([{ siret: E.siret }]);
    expect(await optionAppelOccupe(db, E)).toBe(true);
    const where = (findMany.mock.calls[0] as unknown as [{ where: Record<string, unknown> }])[0]
      .where;
    expect(where["OR"]).toEqual([{ siren: E.siren }, { siret: { startsWith: E.siren } }]);
    // Le SIREN se déduit aussi du SIRET seul.
    const b = demandes([]);
    await optionAppelOccupe(b.db, { siren: null, siret: E.siret });
    const w2 = (b.findMany.mock.calls[0] as unknown as [{ where: Record<string, unknown> }])[0]
      .where;
    expect(w2["OR"]).toEqual([{ siren: E.siren }, { siret: { startsWith: E.siren } }]);
  });
  it("sans SIREN lisible : rien n'est lu, jamais « occupé »", async () => {
    const { db, findMany } = demandes([{ siret: null }]);
    expect(await optionAppelOccupe(db, { siren: null, siret: null })).toBe(false);
    expect(await optionAppelOccupe(db, { siren: "", siret: " " })).toBe(false);
    expect(findMany).not.toHaveBeenCalled();
  });
  it("copie partielle du client (sans le délégué) : libre, sans erreur", async () => {
    expect(await optionAppelOccupe({} as never, E)).toBe(false);
  });
  it("rend un booléen : l'autre apporteur n'est jamais nommé", async () => {
    const { db } = demandes([{ siret: E.siret }]);
    expect(typeof (await optionAppelOccupe(db, E))).toBe("boolean");
  });
});

describe("verrouillerDemande", () => {
  const tx = () => {
    const cles: string[] = [];
    return {
      cles,
      tx: {
        $executeRaw: async (_s: TemplateStringsArray, ...v: unknown[]) => {
          cles.push(String(v[0]));
          return 1;
        },
      },
    };
  };
  it("un SIREN : même clé que l'existant", async () => {
    const t = tx();
    await verrouillerDemande(t.tx, { siren: "552100554", demandeId: "d1" });
    expect(t.cles).toEqual(["apporteurs-siren:552100554"]);
  });
  it("sans SIREN : verrou de la demande", async () => {
    const t = tx();
    await verrouillerDemande(t.tx, { siren: null, demandeId: "d1" });
    expect(t.cles).toEqual(["apporteurs-demande:d1"]);
  });
  it("les deux : SIREN puis demande ; plusieurs SIREN triés, sans doublon", async () => {
    const t = tx();
    await verrouillerDemande(t.tx, {
      siren: ["732829320", "552100554", "732829320"],
      demandeId: "d1",
      avecDemande: true,
    });
    expect(t.cles).toEqual([
      "apporteurs-siren:552100554",
      "apporteurs-siren:732829320",
      "apporteurs-demande:d1",
    ]);
  });
  it("l'ordre ne dépend pas de l'ordre reçu (deux appelants ne s'interbloquent pas)", async () => {
    const a = tx();
    const b = tx();
    await verrouillerDemande(a.tx, { siren: ["552100554", "732829320"] });
    await verrouillerDemande(b.tx, { siren: ["732829320", "552100554"] });
    expect(a.cles).toEqual(b.cles);
    expect(a.cles).toEqual(["apporteurs-siren:552100554", "apporteurs-siren:732829320"]);
  });
  it("rien à verrouiller : erreur franche", async () => {
    await expect(verrouillerDemande(tx().tx, { siren: null })).rejects.toThrow();
  });
});

describe("causeUnicite", () => {
  const p2002 = (target: unknown, message = "") => ({ code: "P2002", message, meta: { target } });
  it("formes lues : liste de colonnes, nom d'index, message seul", () => {
    expect(causeUnicite(p2002(["siret"]))).toBe("option_occupee");
    expect(causeUnicite(p2002(INDEX_UNE_OPTION_PAR_SIRET))).toBe("option_occupee");
    expect(
      causeUnicite(p2002(undefined, `Unique constraint failed on ${INDEX_UNE_OPTION_PAR_SIRET}`)),
    ).toBe("option_occupee");
    expect(causeUnicite(p2002(["demande_id", "cle_envoi"]))).toBe("cle_envoi");
    expect(causeUnicite(p2002("team_member_demande_appels_demande_id_cle_envoi_key"))).toBe(
      "cle_envoi",
    );
  });
  it("autre unicité ou autre erreur : null", () => {
    expect(causeUnicite(p2002(["email"]))).toBeNull();
    // Une colonne `siret` seule d'une AUTRE table (prospection) n'est pas l'option ; sans nom de modèle, elle l'est.
    expect(
      causeUnicite({ code: "P2002", meta: { target: ["siret"], modelName: "ProspectEntreprise" } }),
    ).toBeNull();
    expect(
      causeUnicite({ code: "P2002", meta: { target: ["siret"], modelName: "TeamMemberDemande" } }),
    ).toBe("option_occupee");
    expect(causeUnicite({ code: "P2034" })).toBeNull();
    expect(causeUnicite(null)).toBeNull();
  });
});

describe("relance de sérialisation", () => {
  it("40P01 est un conflit, nu ou enveloppé par P2010 ; P2002 n'en est jamais un", () => {
    expect(estConflitSerialisation({ code: "P2010", meta: { code: "40P01" } })).toBe(true);
    expect(estConflitSerialisation({ code: "P2010", meta: { code: "40001" } })).toBe(true);
    expect(estConflitSerialisation({ code: "P2002", meta: { code: "40P01" } })).toBe(false);
    expect(estConflitSerialisation({ code: "P2010", meta: { code: "23505" } })).toBe(false);
  });
  it("rejoue un interblocage puis réussit ; ne rejoue pas P2002", async () => {
    let n = 0;
    expect(
      await avecRelanceSerialisation(async () => {
        if (++n < 2) throw { code: "P2010", meta: { code: "40P01" } };
        return "ok";
      }),
    ).toBe("ok");
    expect(n).toBe(2);
    let m = 0;
    await expect(
      avecRelanceSerialisation(async () => {
        m++;
        throw { code: "P2002" };
      }),
    ).rejects.toMatchObject({ code: "P2002" });
    expect(m).toBe(1);
  });
});

describe("relance de sérialisation : épuisement", () => {
  it("40P01 rejoué jusqu'à épuisement des essais, puis erreur de conflit", async () => {
    vi.useFakeTimers();
    try {
      let n = 0;
      const p = avecRelanceSerialisation(async () => {
        n++;
        throw { code: "P2010", meta: { code: "40P01" } };
      }, 3);
      const verdict = expect(p).rejects.toBeInstanceOf(ConflitSerialisationError);
      await vi.runAllTimersAsync();
      await verdict;
      expect(n).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("occupation : toutes les lectures passent par le client reçu", () => {
  it("lireAutresOccupants et perimetreOccupe ne touchent jamais le client global", async () => {
    global.appels.length = 0;
    const lu: string[] = [];
    const delegue = (nom: string, lignes: unknown[] = []) => ({
      findMany: vi.fn(async () => {
        lu.push(nom);
        return lignes;
      }),
    });
    const tx = {
      presentationEntreprise: delegue("tx.presentationEntreprise", [
        {
          id: "p1",
          apporteurId: "a2",
          statut: "terminee",
          contactEnvoyeAt: null,
          recueAt: new Date(),
          protegeeJusquAt: null,
        },
      ]),
      presentationEtablissement: delegue("tx.presentationEtablissement"),
      presentationReservation: delegue("tx.presentationReservation"),
      priseEnChargeSociete: delegue("tx.priseEnChargeSociete"),
      teamMemberDemande: delegue("tx.teamMemberDemande"),
    };
    await lireAutresOccupants(tx as never, {
      siren: E.siren,
      saufApporteurId: "a1",
      perimetre: { siret: null, entreprise: true, exclus: [] },
    });
    await perimetreOccupe(
      tx as never,
      { siren: E.siren, siret: E.siret, entreprise: false },
      new Date(),
    );
    expect(global.appels).toEqual([]);
    expect(lu).toEqual(
      expect.arrayContaining([
        "tx.presentationEtablissement",
        "tx.presentationReservation",
        "tx.teamMemberDemande",
      ]),
    );
  });
});
