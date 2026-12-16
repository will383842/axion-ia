// [Partie B, PR 12] Suivi d'une demande par la personne : un geste, une note de 280 caractères, jamais une mesure.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  interrupteur: vi.fn(),
  demandeFindFirst: vi.fn(),
  demandeFindMany: vi.fn(),
  demandeUpdateMany: vi.fn(),
  demandeFindUnique: vi.fn(),
  suiviCreate: vi.fn(),
  suiviFindMany: vi.fn(),
  suiviFindFirst: vi.fn(),
  eventCreate: vi.fn(),
  apporteurs: vi.fn(),
  evaluer: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: {
      findFirst: (...a: unknown[]) => h.demandeFindFirst(...a),
      findMany: (...a: unknown[]) => h.demandeFindMany(...a),
      updateMany: (...a: unknown[]) => h.demandeUpdateMany(...a),
      findUnique: (...a: unknown[]) => h.demandeFindUnique(...a),
    },
    teamMemberSuivi: {
      create: (...a: unknown[]) => h.suiviCreate(...a),
      findMany: (...a: unknown[]) => h.suiviFindMany(...a),
      findFirst: (...a: unknown[]) => h.suiviFindFirst(...a),
    },
    teamMemberEvent: { create: (...a: unknown[]) => h.eventCreate(...a) },
    apporteurReseau: { findMany: (...a: unknown[]) => h.apporteurs(...a) },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { suiviDemandePage: "equipe.suivi_demande_page" },
  interrupteurEquipeActif: (...a: unknown[]) => h.interrupteur(...a),
}));
vi.mock("../affectation-demande-page", () => ({
  evaluerEtAppliquerAffectation: (...a: unknown[]) => h.evaluer(...a),
}));

import {
  attribuerCasATrancher,
  completerSiretConsole,
  enregistrerGeste,
  enregistrerSiretSeul,
  lireVueSuiviConsole,
} from "../suivi-demande-page";

const NOW = new Date("2026-12-15T10:00:00Z");
const SIRET = "73282932000074";

beforeEach(() => {
  vi.clearAllMocks();
  h.interrupteur.mockResolvedValue(true);
  h.demandeFindFirst.mockResolvedValue({ id: "d1", memberId: "m1" });
  h.suiviFindFirst.mockResolvedValue(null);
  h.evaluer.mockResolvedValue({ ok: true, affectation: "gardee" });
});

describe("enregistrerGeste", () => {
  it("un geste « pas joint » est écrit puis l'affectation est réévaluée", async () => {
    const r = await enregistrerGeste({
      demandeId: "d1",
      apporteurId: "a1",
      geste: "pas_joint",
      choix: "messagerie",
      note: "  Message laissé  ",
      maintenant: NOW,
    });
    expect(r).toEqual({ ok: true, affectation: "gardee" });
    expect(h.suiviCreate.mock.calls[0]![0].data).toMatchObject({
      geste: "pas_joint",
      note: "Message laissé",
      rappelPrevuAt: null,
      apporteurId: "a1",
    });
    expect(h.evaluer).toHaveBeenCalledWith("d1", { maintenant: NOW });
  });

  it("un geste « joint » arrête les relances J+2 et J+7 (motif joint) ; « pas joint » non", async () => {
    await enregistrerGeste({ demandeId: "d1", apporteurId: "a1", geste: "joint", maintenant: NOW });
    expect(h.demandeUpdateMany).toHaveBeenCalledWith({
      where: { id: "d1", relancesArreteesAt: null },
      data: { relancesArreteesAt: NOW, relancesMotif: "joint" },
    });
    h.demandeUpdateMany.mockClear();
    await enregistrerGeste({
      demandeId: "d1",
      apporteurId: "a1",
      geste: "pas_joint",
      maintenant: NOW,
    });
    expect(h.demandeUpdateMany).not.toHaveBeenCalled();
  });

  it("la trace n'emporte jamais la note", async () => {
    await enregistrerGeste({
      demandeId: "d1",
      apporteurId: "a1",
      geste: "joint",
      note: "secret de la note",
      maintenant: NOW,
    });
    expect(JSON.stringify(h.eventCreate.mock.calls[0]![0])).not.toContain("secret");
  });

  it("note de 281 caractères : refusée, jamais coupée", async () => {
    const r = await enregistrerGeste({
      demandeId: "d1",
      apporteurId: "a1",
      geste: "joint",
      note: "x".repeat(281),
      maintenant: NOW,
    });
    expect(r).toEqual({ ok: false, motif: "note_trop_longue" });
    expect(h.suiviCreate).not.toHaveBeenCalled();
  });

  it("note de 280 caractères : acceptée", async () => {
    const r = await enregistrerGeste({
      demandeId: "d1",
      apporteurId: "a1",
      geste: "joint",
      note: "x".repeat(280),
      maintenant: NOW,
    });
    expect(r.ok).toBe(true);
  });

  it("« je rappellerai » exige une date de rappel future", async () => {
    expect(
      await enregistrerGeste({
        demandeId: "d1",
        apporteurId: "a1",
        geste: "prevu",
        maintenant: NOW,
      }),
    ).toEqual({ ok: false, motif: "rappel_manquant" });
    expect(
      await enregistrerGeste({
        demandeId: "d1",
        apporteurId: "a1",
        geste: "prevu",
        rappelPrevuAt: new Date("2026-12-14T10:00:00Z"),
        maintenant: NOW,
      }),
    ).toEqual({ ok: false, motif: "rappel_dans_le_passe" });
  });

  it("choix hors liste et SIRET invalide : refusés", async () => {
    expect(
      await enregistrerGeste({
        demandeId: "d1",
        apporteurId: "a1",
        geste: "joint",
        choix: "zzz",
        maintenant: NOW,
      }),
    ).toEqual({ ok: false, motif: "choix_invalide" });
    expect(
      await enregistrerGeste({
        demandeId: "d1",
        apporteurId: "a1",
        geste: "joint",
        siret: "123",
        maintenant: NOW,
      }),
    ).toEqual({ ok: false, motif: "siret_invalide" });
  });

  it("SIRET valable saisi par la personne : gardé sur la ligne de suivi", async () => {
    await enregistrerGeste({
      demandeId: "d1",
      apporteurId: "a1",
      geste: "joint",
      siret: SIRET,
      maintenant: NOW,
    });
    expect(h.suiviCreate.mock.calls[0]![0].data.siret).toBe(SIRET);
  });

  it("demande d'une autre personne ou non affectée : refus, aucune écriture", async () => {
    h.demandeFindFirst.mockResolvedValue(null);
    const r = await enregistrerGeste({
      demandeId: "d9",
      apporteurId: "a1",
      geste: "joint",
      maintenant: NOW,
    });
    expect(r).toEqual({ ok: false, motif: "interdit" });
    expect(h.suiviCreate).not.toHaveBeenCalled();
    expect(h.demandeFindFirst.mock.calls[0]![0].where).toMatchObject({ apporteurId: "a1" });
  });

  it("une réévaluation qui échoue ne défait pas le geste écrit", async () => {
    h.evaluer.mockRejectedValue(new Error("panne"));
    const r = await enregistrerGeste({
      demandeId: "d1",
      apporteurId: "a1",
      geste: "joint",
      maintenant: NOW,
    });
    expect(r).toEqual({ ok: true, affectation: null });
  });
});

describe("console", () => {
  it("alerte : rappel annoncé il y a plus de 5 jours ouvrés, sans suite", async () => {
    h.demandeFindMany.mockResolvedValue([
      {
        id: "d1",
        apporteurId: "a1",
        siret: SIRET,
        creeAt: new Date("2026-11-30T09:00:00Z"),
        affectation: "gardee",
        presentationId: "p1",
      },
    ]);
    h.suiviFindMany.mockResolvedValue([
      {
        demandeId: "d1",
        geste: "prevu",
        gesteAt: new Date("2026-11-30T10:00:00Z"),
        rappelPrevuAt: new Date("2026-12-01T10:00:00Z"),
        note: null,
      },
    ]);
    h.apporteurs.mockResolvedValue([{ id: "a1", prenom: "Marie" }]);
    const v = await lireVueSuiviConsole(NOW);
    expect(v.alertes).toHaveLength(1);
    expect(v.alertes[0]?.prenom).toBe("Marie");
  });

  it("pas d'alerte quand un geste « joint » suit l'annonce ; SIRET manquant listé", async () => {
    h.demandeFindMany.mockResolvedValue([
      {
        id: "d1",
        apporteurId: "a1",
        siret: null,
        creeAt: new Date("2026-11-30T09:00:00Z"),
        affectation: "provisoire",
        presentationId: null,
      },
    ]);
    h.suiviFindMany.mockResolvedValue([
      {
        demandeId: "d1",
        geste: "prevu",
        gesteAt: new Date("2026-11-30T10:00:00Z"),
        rappelPrevuAt: new Date("2026-12-01T10:00:00Z"),
        note: null,
      },
      {
        demandeId: "d1",
        geste: "joint",
        gesteAt: new Date("2026-12-02T10:00:00Z"),
        rappelPrevuAt: null,
        note: null,
      },
    ]);
    h.apporteurs.mockResolvedValue([{ id: "a1", prenom: "Marie" }]);
    const v = await lireVueSuiviConsole(NOW);
    expect(v.alertes).toHaveLength(0);
    expect(v.siretACompleter).toHaveLength(1);
  });

  it("les gestes de chaque demande restent à elle : ni alerte ni note d'une autre personne", async () => {
    const creeAt = new Date("2026-11-30T09:00:00Z");
    h.demandeFindMany.mockResolvedValue([
      {
        id: "d1",
        apporteurId: "a1",
        siret: SIRET,
        creeAt,
        affectation: "gardee",
        presentationId: "p1",
      },
      {
        id: "d2",
        apporteurId: "a2",
        siret: SIRET,
        creeAt,
        affectation: "gardee",
        presentationId: "p2",
      },
    ]);
    h.suiviFindMany.mockResolvedValue([
      {
        demandeId: "d1",
        geste: "prevu",
        gesteAt: new Date("2026-11-30T10:00:00Z"),
        rappelPrevuAt: new Date("2026-12-01T10:00:00Z"),
        note: "note de la personne 1",
        siret: null,
      },
      {
        demandeId: "d2",
        geste: "joint",
        gesteAt: new Date("2026-12-02T10:00:00Z"),
        rappelPrevuAt: null,
        note: "note de la personne 2",
        siret: null,
      },
    ]);
    h.apporteurs.mockResolvedValue([
      { id: "a1", prenom: "Marie" },
      { id: "a2", prenom: "Paul" },
    ]);
    const v = await lireVueSuiviConsole(NOW);
    // d1 : le « joint » de d2 n'efface pas son alerte ; d2 : aucune alerte.
    expect(v.alertes.map((l) => l.demandeId)).toEqual(["d1"]);
    expect(v.alertes[0]?.note).toBe("note de la personne 1");
  });

  it("à trancher : le SIRET saisi par la personne est montré « à confirmer »", async () => {
    h.demandeFindMany.mockResolvedValue([
      {
        id: "d1",
        apporteurId: "a1",
        siret: null,
        creeAt: new Date("2026-12-14T09:00:00Z"),
        affectation: "a_trancher",
        presentationId: null,
      },
    ]);
    h.suiviFindMany.mockResolvedValue([
      {
        demandeId: "d1",
        geste: "prevu",
        gesteAt: new Date("2026-12-14T10:00:00Z"),
        rappelPrevuAt: new Date("2026-12-20T10:00:00Z"),
        note: null,
        siret: SIRET,
      },
    ]);
    h.apporteurs.mockResolvedValue([{ id: "a1", prenom: "Marie" }]);
    const v = await lireVueSuiviConsole(NOW);
    expect(v.aTrancher[0]).toMatchObject({ siret: SIRET, siretConfirme: false });
  });

  it("attribuer : seulement un cas à trancher, SIRET connu, arbitrage transmis", async () => {
    h.demandeFindUnique.mockResolvedValue({ affectation: "gardee", siret: SIRET });
    expect((await attribuerCasATrancher("d1", "admin1", null, NOW)).ok).toBe(false);
    h.demandeFindUnique.mockResolvedValue({ affectation: "a_trancher", siret: null });
    expect((await attribuerCasATrancher("d1", "admin1", null, NOW)).ok).toBe(false);
    h.evaluer.mockResolvedValue({ ok: true, affectation: "provisoire" });
    const r = await attribuerCasATrancher("d1", "admin1", SIRET, NOW);
    expect(r).toEqual({ ok: true, affectation: "provisoire" });
    expect(h.evaluer).toHaveBeenCalledWith("d1", {
      maintenant: NOW,
      siretConsole: SIRET,
      parId: "admin1",
      arbitrage: "attribuer",
    });
  });

  it("lecture en panne : vue vide, jamais d'exception", async () => {
    h.demandeFindMany.mockRejectedValue(new Error("db"));
    expect(await lireVueSuiviConsole(NOW)).toEqual({
      alertes: [],
      siretACompleter: [],
      aTrancher: [],
    });
  });

  it("SIRET de la console : refusé s'il est invalide, sinon transmis à l'affectation", async () => {
    expect((await completerSiretConsole("d1", "12", "admin1", NOW)).ok).toBe(false);
    h.evaluer.mockResolvedValue({ ok: true, affectation: "provisoire" });
    const r = await completerSiretConsole("d1", SIRET, "admin1", NOW);
    expect(r).toEqual({ ok: true, affectation: "provisoire" });
    expect(h.evaluer).toHaveBeenCalledWith("d1", {
      maintenant: NOW,
      siretConsole: SIRET,
      parId: "admin1",
    });
  });
});

describe("D1 : demande sans SIRET, SIRET seul (aucun geste)", () => {
  it("écrit une ligne au geste « siret », n'est jamais un geste, puis réévalue", async () => {
    const r = await enregistrerSiretSeul({
      demandeId: "d1",
      apporteurId: "a1",
      siret: SIRET,
      maintenant: NOW,
    });
    expect(r).toEqual({ ok: true, affectation: "gardee" });
    expect(h.demandeFindFirst.mock.calls[0]![0].where).toMatchObject({
      id: "d1",
      apporteurId: "a1",
      affectation: { in: ["provisoire", "gardee", "a_trancher"] },
      siret: null,
    });
    expect(h.suiviCreate.mock.calls[0]![0].data).toMatchObject({
      geste: "siret",
      siret: SIRET,
      apporteurId: "a1",
    });
    expect(JSON.stringify(h.eventCreate.mock.calls[0]![0])).not.toContain(SIRET);
    expect(h.evaluer).toHaveBeenCalledTimes(1);
  });
  it("SIRET absent ou invalide : refus, rien d'écrit", async () => {
    for (const [siret, motif] of [
      [null, "siret_manquant"],
      ["  ", "siret_manquant"],
      ["12", "siret_invalide"],
    ] as const) {
      const r = await enregistrerSiretSeul({ demandeId: "d1", apporteurId: "a1", siret });
      expect(r).toEqual({ ok: false, motif });
    }
    expect(h.suiviCreate).not.toHaveBeenCalled();
  });
  it("demande d'une autre personne, ou déjà munie d'un SIRET : « interdit »", async () => {
    h.demandeFindFirst.mockResolvedValue(null);
    const r = await enregistrerSiretSeul({ demandeId: "d1", apporteurId: "a2", siret: SIRET });
    expect(r).toEqual({ ok: false, motif: "interdit" });
    expect(h.suiviCreate).not.toHaveBeenCalled();
  });
});

describe("relecture de la PR 3825", () => {
  it("D7 : une demande non affectée (« aucune ») ou perdue n'accepte aucun suivi", async () => {
    await enregistrerGeste({ demandeId: "d1", apporteurId: "a1", geste: "joint", maintenant: NOW });
    await enregistrerSiretSeul({
      demandeId: "d1",
      apporteurId: "a1",
      siret: SIRET,
      maintenant: NOW,
    });
    for (const [appel] of h.demandeFindFirst.mock.calls as [{ where: { affectation: unknown } }][])
      expect(appel.where.affectation).toEqual({ in: ["provisoire", "gardee", "a_trancher"] });
  });

  it("parcours 3 : un geste identique de moins de 60 s n'est pas réécrit ni réévalué", async () => {
    h.suiviFindFirst.mockResolvedValue({ id: "s-deja" });
    h.demandeFindUnique.mockResolvedValue({ affectation: "gardee" });
    const r = await enregistrerGeste({
      demandeId: "d1",
      apporteurId: "a1",
      geste: "joint",
      note: "Rendez-vous lundi",
      maintenant: NOW,
    });
    expect(r).toEqual({ ok: true, affectation: "gardee" });
    expect(h.suiviCreate).not.toHaveBeenCalled();
    expect(h.evaluer).not.toHaveBeenCalled();
    const where = h.suiviFindFirst.mock.calls[0]![0].where;
    expect(where).toMatchObject({ demandeId: "d1", geste: "joint", note: "Rendez-vous lundi" });
    expect(where.gesteAt.gte).toEqual(new Date(NOW.getTime() - 60_000));
  });

  it("parcours 3 : un SIRET seul envoyé deux fois n'écrit qu'une ligne", async () => {
    h.suiviFindFirst.mockResolvedValue({ id: "s-deja" });
    const r = await enregistrerSiretSeul({
      demandeId: "d1",
      apporteurId: "a1",
      siret: SIRET,
      maintenant: NOW,
    });
    expect(r.ok).toBe(true);
    expect(h.suiviCreate).not.toHaveBeenCalled();
  });
});
