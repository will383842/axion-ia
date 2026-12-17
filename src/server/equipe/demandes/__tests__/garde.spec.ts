/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  allume: true,
  indispo: false,
  occupee: false,
  luiMeme: false,
  luiMemeAppels: [] as Array<Record<string, unknown>>,
  identiteErreur: false,
  dejaFirst: null as null | { id: string },
  demandesFirstWhere: [] as Array<Record<string, unknown>>,
  submissionsEmpreinte: [] as Array<{ id: string }>,
}));
vi.mock("../garde-occupation", () => ({
  occupeeParUnAutre: async () => etat.occupee,
  occupeeParLuiMeme: async (_db: unknown, e: Record<string, unknown>) => {
    etat.luiMemeAppels.push(e);
    return etat.luiMeme;
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    gardeDemandes: "equipe.garde_demandes",
    indisponibilites: "equipe.indisponibilites",
  },
  interrupteurEquipeActif: async (cle: string) =>
    cle === "equipe.garde_demandes" ? etat.allume : etat.indispo,
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../emails-garde", () => ({ envoyerEmailApporteurGarde: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterDemandeNonRappelee: vi.fn(),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v, encryptPii: (v: string) => v }));

import { jourParis } from "../garde-libelles";
import {
  libelleLimite,
  lireDemiJourneesFermees,
  passerGardes,
  poserGarde,
  regimeDemande,
  type DependancesGardes,
} from "../garde";

type Ligne = {
  id: string;
  memberId: string;
  apporteurId: string | null;
  submissionId: string;
  siren: string | null;
  regime: string | null;
  gardeJusquAt: Date | null;
  promesseClientAt: Date | null;
  rappelGardeEnvoyeAt: Date | null;
  rappelPersonneAt: Date | null;
  repriseAt: Date | null;
  repriseMotif: string | null;
  reprisePar: string | null;
  creeAt: Date;
};

const LIMITE = new Date("2026-12-16T17:00:00.000Z"); // 18 h 00 à Paris
const h = {
  lignes: [] as Ligne[],
  blocages: [] as Array<Record<string, unknown>>,
  evenements: [] as Array<Record<string, unknown>>,
  erreur: null as unknown,
};

function ligne(p: Partial<Ligne> = {}): Ligne {
  return {
    id: "d1",
    memberId: "m1",
    apporteurId: "a1",
    submissionId: "s1",
    siren: "123456789",
    regime: "garde_v3",
    gardeJusquAt: LIMITE,
    promesseClientAt: new Date("2026-12-17T10:00:00.000Z"),
    rappelGardeEnvoyeAt: null,
    rappelPersonneAt: null,
    repriseAt: null,
    repriseMotif: null,
    reprisePar: null,
    creeAt: new Date("2026-12-16T10:00:00.000Z"),
    ...p,
  };
}

function colle(l: Ligne, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([k, v]) => {
    const x = (l as Record<string, unknown>)[k];
    if (v !== null && typeof v === "object" && !(v instanceof Date)) {
      const o = v as { gt?: Date; lte?: Date; not?: unknown };
      if (o.gt) return x instanceof Date && x.getTime() > o.gt.getTime();
      if (o.lte) return x instanceof Date && x.getTime() <= o.lte.getTime();
      if ("not" in o) return x !== o.not;
      return true;
    }
    return x === v;
  });
}

function db() {
  return {
    teamMemberDemande: {
      findMany: async (a: { where: Record<string, unknown> }) => {
        if (h.erreur) throw h.erreur;
        const w = { ...a.where } as Record<string, unknown>;
        const g = w.gardeJusquAt as { gt?: Date; lte?: Date } | undefined;
        delete w.gardeJusquAt;
        return h.lignes.filter((l) => {
          if (!colle(l, w)) return false;
          if (!g || !l.gardeJusquAt) return !g;
          if (g.gt && l.gardeJusquAt.getTime() <= g.gt.getTime()) return false;
          if (g.lte && l.gardeJusquAt.getTime() > (g.lte as Date).getTime()) return false;
          return true;
        });
      },
      updateMany: async (a: { where: Record<string, unknown>; data: Partial<Ligne> }) => {
        const cible = h.lignes.filter((l) => colle(l, a.where));
        for (const l of cible) Object.assign(l, a.data);
        return { count: cible.length };
      },
      findFirst: async (a: { where: Record<string, unknown> }) => {
        etat.demandesFirstWhere.push(a.where);
        return etat.dejaFirst;
      },
    },
    teamMemberEvent: {
      create: async (a: { data: Record<string, unknown> }) => {
        h.evenements.push(a.data);
        return {};
      },
    },
    submission: {
      findUnique: async () => {
        if (etat.identiteErreur) throw new Error("déchiffrement");
        return {
          companyName: "Atelier Démo",
          contactName: "Camille Démo",
          contactEmailHash: "h".repeat(64),
        };
      },
      findMany: async () => etat.submissionsEmpreinte,
    },
    teamMember: { findUnique: async () => ({ firstName: "Camille" }) },
    apporteurReseau: {
      findUnique: async () => ({ prenom: "Dominique", email: "a@exemple.invalid" }),
    },
    apporteurBlocageDeclaration: {
      create: async (a: { data: Record<string, unknown> }) => {
        if (h.blocages.some((b) => b.demandeId === a.data.demandeId)) {
          throw Object.assign(new Error("unique"), { code: "P2002" });
        }
        h.blocages.push(a.data);
        return {};
      },
      findMany: async () => [],
    },
    apporteurIndisponibilite: { count: async () => 0 },
    siteSetting: { findUnique: async () => null },
  } as unknown as Parameters<typeof passerGardes>[1];
}

function dep() {
  return {
    envoyer: vi.fn(async () => "envoye"),
    alerter: vi.fn(async () => "envoye"),
  } as unknown as DependancesGardes & {
    envoyer: ReturnType<typeof vi.fn>;
    alerter: ReturnType<typeof vi.fn>;
  };
}

beforeEach(() => {
  etat.allume = true;
  etat.indispo = false;
  etat.occupee = false;
  etat.luiMeme = false;
  etat.luiMemeAppels = [];
  etat.identiteErreur = false;
  etat.dejaFirst = null;
  etat.demandesFirstWhere = [];
  etat.submissionsEmpreinte = [];
  h.lignes = [];
  h.blocages = [];
  h.evenements = [];
  h.erreur = null;
});

describe("passerGardes : interrupteur éteint", () => {
  it("n'écrit rien, n'envoie rien, n'alerte personne", async () => {
    etat.allume = false;
    h.lignes = [ligne({ gardeJusquAt: new Date("2026-12-16T09:00:00.000Z") })];
    const d = dep();
    const r = await passerGardes(new Date("2026-12-16T17:30:00.000Z"), db(), d);
    expect(r).toEqual({ rappels: 0, reprises: 0 });
    expect(h.lignes[0]!.repriseAt).toBeNull();
    expect(d.envoyer).not.toHaveBeenCalled();
    expect(d.alerter).not.toHaveBeenCalled();
    expect(h.blocages).toHaveLength(0);
  });
});

describe("rappel une heure avant", () => {
  it("part une fois, 1 h avant l'heure limite, et pas avant", async () => {
    h.lignes = [ligne()];
    const d = dep();
    expect((await passerGardes(new Date("2026-12-16T15:59:00.000Z"), db(), d)).rappels).toBe(0);
    expect(d.envoyer).not.toHaveBeenCalled();
    expect((await passerGardes(new Date("2026-12-16T16:00:00.000Z"), db(), d)).rappels).toBe(1);
    expect(d.envoyer).toHaveBeenCalledTimes(1);
    expect(d.envoyer.mock.calls[0]![0]).toMatchObject({
      etape: "rappel",
      demandeId: "d1",
      limite: "18 h 00",
    });
    // Passage lancé une seconde fois : mêmes écritures, aucun e-mail de plus.
    await passerGardes(new Date("2026-12-16T16:05:00.000Z"), db(), d);
    expect(d.envoyer).toHaveBeenCalledTimes(1);
  });

  it("ne part pas si le collaborateur a déjà cliqué", async () => {
    h.lignes = [ligne({ rappelPersonneAt: new Date("2026-12-16T11:00:00.000Z") })];
    const d = dep();
    await passerGardes(new Date("2026-12-16T16:30:00.000Z"), db(), d);
    expect(d.envoyer).not.toHaveBeenCalled();
  });

  it("libère la ligne si la mise en file échoue, pour réessayer au passage suivant", async () => {
    h.lignes = [ligne()];
    const d = dep();
    d.envoyer.mockResolvedValueOnce("indisponible");
    await passerGardes(new Date("2026-12-16T16:10:00.000Z"), db(), d);
    expect(h.lignes[0]!.rappelGardeEnvoyeAt).toBeNull();
    await passerGardes(new Date("2026-12-16T16:15:00.000Z"), db(), d);
    expect(d.envoyer).toHaveBeenCalledTimes(2);
    expect(h.lignes[0]!.rappelGardeEnvoyeAt).not.toBeNull();
  });
});

describe("bascule à l'heure limite", () => {
  it("reprend à l'heure limite (pas à l'heure du passage), bloque, prévient, alerte", async () => {
    h.lignes = [ligne()];
    const d = dep();
    const r = await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d);
    expect(r.reprises).toBe(1);
    const l = h.lignes[0]!;
    expect(l.repriseAt?.toISOString()).toBe(LIMITE.toISOString());
    expect(l.repriseMotif).toBe("garde_echue");
    expect(l.reprisePar).toBe("systeme");
    expect(h.blocages).toHaveLength(1);
    expect(h.blocages[0]).toMatchObject({
      apporteurId: "a1",
      siren: "123456789",
      motif: "sans_clic",
    });
    expect((h.blocages[0]!.finAt as Date).getTime()).toBeGreaterThan(
      LIMITE.getTime() + 59 * 86_400_000,
    );
    expect(d.envoyer.mock.calls.at(-1)![0]).toMatchObject({
      etape: "reprise",
      limite: "18 h 00",
    });
    // Même jour que le refus « Déclarable à partir du JJ/MM » : le PREMIER jour déclarable, jamais le dernier bloqué.
    const fin = h.blocages[0]!.finAt as Date;
    expect(jourParis(fin)).toBe("2027-02-13");
    expect(d.envoyer.mock.calls.at(-1)![0]).toMatchObject({ declarableDes: "14 février 2027" });
    expect(d.alerter).toHaveBeenCalledTimes(1);
    expect(d.alerter.mock.calls[0]![0]).toMatchObject({ etape: "reprise", motif: "garde_echue" });
    // RGPD C7 : l'alerte Telegram ne reçoit ni prénom ni entreprise.
    expect(d.alerter.mock.calls[0]![0]).not.toHaveProperty("prenomPersonne");
    expect(d.alerter.mock.calls[0]![0]).not.toHaveProperty("entreprise");
    expect(h.evenements.some((e) => e.action === "demande.reprise")).toBe(true);
  });

  it("est idempotent : un second passage ne refait ni blocage, ni e-mail, ni alerte", async () => {
    h.lignes = [ligne()];
    const d = dep();
    await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d);
    const r = await passerGardes(new Date("2026-12-16T17:10:00.000Z"), db(), d);
    expect(r.reprises).toBe(0);
    expect(h.blocages).toHaveLength(1);
    expect(d.envoyer).toHaveBeenCalledTimes(1);
    expect(d.alerter).toHaveBeenCalledTimes(1);
  });

  it("ne reprend jamais une demande déjà cliquée", async () => {
    h.lignes = [ligne({ rappelPersonneAt: new Date("2026-12-16T16:59:59.000Z") })];
    const d = dep();
    expect((await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d)).reprises).toBe(0);
    expect(h.lignes[0]!.repriseAt).toBeNull();
    expect(h.blocages).toHaveLength(0);
  });

  it("ne touche pas une demande hors du régime", async () => {
    h.lignes = [ligne({ regime: null })];
    const d = dep();
    expect((await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d)).reprises).toBe(0);
  });

  it("l'apporteur tenait déjà l'entreprise par une présentation née avant la réception : aucun blocage", async () => {
    etat.luiMeme = true;
    h.lignes = [ligne()];
    await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), dep());
    expect(h.blocages).toHaveLength(0);
    // La lecture porte sur l'instant de réception de la demande, pas sur l'heure du passage.
    expect(etat.luiMemeAppels[0]).toMatchObject({
      apporteurId: "a1",
      siren: "123456789",
      recuAt: new Date("2026-12-16T10:00:00.000Z"),
    });
  });

  it("sans SIREN, bloque par l'empreinte de l'e-mail du client (jamais l'adresse)", async () => {
    h.lignes = [ligne({ siren: null })];
    await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), dep());
    expect(h.blocages[0]).toMatchObject({ siren: null, empreinteEmail: "h".repeat(64) });
  });

  it("tolère une colonne absente (P2022) : sortie silencieuse", async () => {
    h.erreur = Object.assign(new Error("absent"), { code: "P2022" });
    const r = await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), dep());
    expect(r).toEqual({ rappels: 0, reprises: 0 });
  });
});

describe("poserGarde et régime", () => {
  it("le régime ne vaut pour personne tant que l'avenant final (L8) n'existe pas", async () => {
    expect(await regimeDemande("a1", new Date())).toBe(false);
    h.lignes = [ligne({ regime: null, gardeJusquAt: null })];
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      new Date("2026-12-16T09:30:00.000Z"),
      null,
      db(),
    );
    expect(r).toEqual({ statut: "hors_regime" });
    expect(h.lignes[0]!.regime).toBeNull();
  });

  it("interrupteur éteint : hors régime, rien d'écrit", async () => {
    etat.allume = false;
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: null },
      new Date(),
      null,
      db(),
    );
    expect(r.statut).toBe("hors_regime");
  });
});

describe("libellés", () => {
  it("heure du jour, ou jour et heure", () => {
    const l = new Date("2026-12-17T10:00:00.000Z");
    expect(libelleLimite(l, new Date("2026-12-17T08:00:00.000Z"))).toBe("11 h 00");
    expect(libelleLimite(l, new Date("2026-12-16T15:00:00.000Z"))).toBe(
      "jeudi 17 décembre à 11 h 00",
    );
  });

  it("demi-journées fermées : seules les dates bien formées", async () => {
    const base = {
      siteSetting: {
        findUnique: async () => ({
          value: { demiJourneesFermees: ["2026-12-24", "pas une date", 3, "2026-12-31"] },
        }),
      },
    } as unknown as Parameters<typeof lireDemiJourneesFermees>[0];
    expect(await lireDemiJourneesFermees(base)).toEqual(["2026-12-24", "2026-12-31"]);
  });
});

const OUI = async () => true;
const RECUE = new Date("2026-12-16T09:30:00.000Z");
const PAS_GARDEE = () => [ligne({ regime: null, gardeJusquAt: null, promesseClientAt: null })];

describe("correction 2 : doublons bornés, avec échéance, SIREN sinon empreinte", () => {
  it("la recherche d'un doublon est BORNÉE : garde en cours ou réservation de moins de 60 jours", async () => {
    h.lignes = PAS_GARDEE();
    await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      RECUE,
      null,
      db(),
      OUI,
    );
    const w = etat.demandesFirstWhere[0] as { OR: Array<Record<string, { gt: Date }>> };
    expect(w.OR[0]!.gardeJusquAt!.gt.getTime()).toBe(RECUE.getTime());
    expect(w.OR[1]!.rappelPersonneAt!.gt.getTime()).toBe(RECUE.getTime() - 60 * 86_400_000);
    expect(JSON.stringify(w)).not.toContain('"not":null');
  });

  it("un doublon reçoit sa PROPRE échéance (sinon personne ne le reprend jamais)", async () => {
    h.lignes = PAS_GARDEE();
    etat.dejaFirst = { id: "d0" };
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      RECUE,
      null,
      db(),
      OUI,
    );
    expect(r).toEqual({ statut: "doublon" });
    expect(h.lignes[0]!.regime).toBe("garde_v3");
    expect(h.lignes[0]!.gardeJusquAt).toBeInstanceOf(Date);
    expect(h.lignes[0]!.gardeJusquAt!.getTime()).toBeGreaterThan(RECUE.getTime());
  });

  it("l'échéance du doublon est vue par le passage : reprise SANS blocage si l'apporteur tient déjà l'entreprise", async () => {
    h.lignes = [ligne()];
    etat.dejaFirst = { id: "d0" };
    const r = await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), dep());
    expect(r.reprises).toBe(1);
    expect(h.lignes[0]!.repriseAt?.toISOString()).toBe(LIMITE.toISOString());
    expect(h.blocages).toHaveLength(0);
  });

  it("suit un doublon de la réception à l'échéance : aucun rappel, aucun e-mail de reprise", async () => {
    h.lignes = PAS_GARDEE();
    etat.dejaFirst = { id: "d0" };
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      RECUE,
      null,
      db(),
      OUI,
    );
    expect(r).toEqual({ statut: "doublon" });
    const limite = h.lignes[0]!.gardeJusquAt!;
    expect(h.lignes[0]!.promesseClientAt).toBeNull();

    // Une heure avant l'échéance : le rappel avec boutons ne part pas.
    const d = dep();
    const avant = await passerGardes(new Date(limite.getTime() - 30 * 60_000), db(), d);
    expect(avant).toEqual({ rappels: 0, reprises: 0 });
    expect(h.lignes[0]!.rappelGardeEnvoyeAt).toBeNull();
    expect(d.envoyer).not.toHaveBeenCalled();

    // À l'échéance : remis à « à appeler par nous », sans e-mail ni blocage.
    etat.dejaFirst = { id: "d0" };
    const apres = await passerGardes(new Date(limite.getTime() + 5 * 60_000), db(), d);
    expect(apres.rappels).toBe(0);
    expect(apres.reprises).toBe(1);
    expect(h.lignes[0]!.repriseAt?.getTime()).toBe(limite.getTime());
    expect(d.envoyer).not.toHaveBeenCalled();
    expect(h.blocages).toHaveLength(0);
  });

  it("sans SIREN : le doublon se cherche par l'empreinte de l'e-mail", async () => {
    h.lignes = PAS_GARDEE();
    etat.submissionsEmpreinte = [{ id: "s0" }];
    etat.dejaFirst = { id: "d0" };
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: null },
      RECUE,
      "h".repeat(64),
      db(),
      OUI,
    );
    expect(r).toEqual({ statut: "doublon" });
    expect(JSON.stringify(etat.demandesFirstWhere[0])).toContain('"submissionId":{"in":["s0"]}');
  });

  it("sans SIREN ni empreinte : pas de doublon, garde posée", async () => {
    h.lignes = PAS_GARDEE();
    etat.dejaFirst = { id: "d0" };
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: null },
      RECUE,
      null,
      db(),
      OUI,
    );
    expect(r.statut).toBe("garde");
  });
});

describe("correction 3 : l'alerte part même si l'identité ne se lit pas", () => {
  it("lireIdentite lève : alerte envoyée avec les valeurs par défaut", async () => {
    etat.identiteErreur = true;
    h.lignes = [ligne({ siren: "123456789" })];
    const d = dep();
    const r = await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d);
    expect(r.reprises).toBe(1);
    expect(d.alerter).toHaveBeenCalledTimes(1);
    // RGPD C7 : même illisible ou lisible, l'identité ne part plus dans l'alerte.
    expect(d.alerter.mock.calls[0]![0]).toMatchObject({ motif: "garde_echue" });
    expect(d.alerter.mock.calls[0]![0]).not.toHaveProperty("entreprise");
    expect(d.alerter.mock.calls[0]![0]).not.toHaveProperty("prenomPersonne");
  });

  it("e-mail de reprise « indisponible » : retenté (3 essais au plus), l'alerte part quand même", async () => {
    h.lignes = [ligne()];
    const d = dep();
    d.envoyer.mockResolvedValueOnce("indisponible").mockResolvedValueOnce("envoye");
    await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d);
    expect(d.envoyer).toHaveBeenCalledTimes(2);
    expect(d.alerter).toHaveBeenCalledTimes(1);
  });

  it("e-mail de reprise qui lève : alerte envoyée", async () => {
    h.lignes = [ligne()];
    const d = dep();
    d.envoyer.mockRejectedValue(new Error("file"));
    await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d);
    expect(d.alerter).toHaveBeenCalledTimes(1);
  });
});

describe("correction 4 : le conflit avec une autre personne est tranché à la réception", () => {
  it("une autre personne occupe l'entreprise : reprise tout de suite, aucun blocage contre l'apporteur", async () => {
    h.lignes = [{ ...ligne({ regime: null, gardeJusquAt: null }), rappelAxionAt: null } as Ligne];
    etat.occupee = true;
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      RECUE,
      null,
      db(),
      OUI,
    );
    expect(r).toEqual({ statut: "bloque" });
    expect(h.lignes[0]!.repriseAt).toEqual(RECUE);
    expect(h.lignes[0]!.gardeJusquAt).toBeNull();
    expect(h.blocages).toHaveLength(0);
  });
});
