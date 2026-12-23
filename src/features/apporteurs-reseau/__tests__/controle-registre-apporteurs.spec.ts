import { beforeEach, describe, expect, it, vi } from "vitest";

// PR L (point 20) : contrôle périodique du registre public pour les apporteurs sous contrat.

type Ligne = {
  apporteurId: string;
  dernierControleAt: Date;
  etat: string;
  etatDepuis: Date;
  consecutifs: number;
  alerteeAt: Date | null;
};

type Piece = {
  apporteurId: string;
  type: string;
  statut: string;
  remplaceeAt: Date | null;
  verifieeAt: Date | null;
  purgeeAt: Date | null;
};

const etat = vi.hoisted(() => ({
  erreurFindMany: null as unknown,
  apporteurs: [] as Array<Record<string, unknown>>,
  lignes: new Map<string, Record<string, unknown>>(),
  sirets: new Map<string, string>(),
  registre: new Map<string, unknown>(),
  lectures: [] as string[],
  alertes: [] as Array<Record<string, unknown>>,
  argent: new Set<string>(),
  pieces: [] as Piece[],
  erreurPieces: null as unknown,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findMany: vi.fn(async (a: { where: { statut: { in: string[] } } }) =>
        etat.apporteurs.filter((x) => a.where.statut.in.includes(x.statut as string)),
      ),
    },
    pieceApporteur: {
      // Doublure qui filtre VRAIMENT : retirer un filtre du code fait rougir les tests.
      findMany: vi.fn(
        async (a: {
          where: {
            apporteurId: { in: string[] };
            type: string;
            statut: string;
            remplaceeAt: null;
            purgeeAt: null;
            verifieeAt: { not: null };
          };
        }) => {
          if (etat.erreurPieces) throw etat.erreurPieces;
          const w = a.where;
          return etat.pieces.filter(
            (p) =>
              w.apporteurId.in.includes(p.apporteurId) &&
              p.type === w.type &&
              p.statut === w.statut &&
              p.remplaceeAt === w.remplaceeAt &&
              p.purgeeAt === w.purgeeAt &&
              (w.verifieeAt.not === null ? p.verifieeAt !== null : true),
          );
        },
      ),
    },
    apporteurReseauSiret: {
      findMany: vi.fn(async (a?: { where?: { apporteurId?: { in: string[] } } }) =>
        [...etat.sirets]
          .filter(([id]) => !a?.where?.apporteurId?.in || a.where.apporteurId.in.includes(id))
          .map(([apporteurId, siret]) => ({ apporteurId, siret })),
      ),
    },
    apporteurControleRegistre: {
      findMany: vi.fn(async () => {
        if (etat.erreurFindMany) throw etat.erreurFindMany;
        return [...etat.lignes.values()];
      }),
      upsert: vi.fn(
        async (a: {
          where: { apporteurId: string };
          create: Record<string, unknown>;
          update: Record<string, unknown>;
        }) => {
          const id = a.where.apporteurId;
          const avant = etat.lignes.get(id);
          etat.lignes.set(id, avant ? { ...avant, ...a.update } : { ...a.create });
        },
      ),
    },
  },
}));
vi.mock("../retrait", () => ({ argentEnJeu: async (id: string) => etat.argent.has(id) }));
vi.mock("../annuaire", () => ({
  lireRegistre: vi.fn(async (s: string) => {
    etat.lectures.push(`siret:${s}`);
    return etat.registre.get(s) ?? { ok: false, raison: "indisponible" };
  }),
  lireEntrepriseParSiren: vi.fn(async (s: string) => {
    etat.lectures.push(`siren:${s}`);
    return etat.registre.get(s) ?? { ok: false, raison: "indisponible" };
  }),
}));
vi.mock("../alerte-interne", () => ({
  alerteInterne: vi.fn(async (a: Record<string, unknown>) => {
    etat.alertes.push(a);
    return true;
  }),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
import { prisma } from "@/lib/prisma";
import { signalerErreurReseau } from "../signaler";

import {
  controlerRegistreApporteurs,
  justificatifsImmatriculationConformes,
  libelleValideSurJustificatif,
  validesSurJustificatif,
  listerRegistreEnDefaut,
  PLAFOND_CONTROLES,
} from "../controle-registre";

const MAINT = new Date("2026-12-01T10:00:00Z");
const jours = (n: number) => new Date(MAINT.getTime() - n * 86_400_000);
const ACTIVE = { ok: true, entreprise: { active: true } };
const FERMEE = { ok: true, entreprise: { active: false } };
const INTROUVABLE = { ok: false, raison: "introuvable" };

const VERIFIEE = new Date("2026-12-05T10:00:00Z");
const conforme = (apporteurId: string, over: Partial<Piece> = {}): Piece => ({
  apporteurId,
  type: "immatriculation",
  statut: "conforme",
  remplaceeAt: null,
  verifieeAt: VERIFIEE,
  purgeeAt: null,
  ...over,
});

function ajouter(id: string, statut = "signe", siren = "123456789") {
  etat.apporteurs.push({ id, statut, siren });
}
function ligne(id: string, p: Partial<Ligne>) {
  etat.lignes.set(id, {
    apporteurId: id,
    dernierControleAt: jours(30),
    etat: "active",
    etatDepuis: jours(30),
    consecutifs: 1,
    alerteeAt: null,
    ...p,
  });
}

beforeEach(() => {
  etat.apporteurs = [];
  etat.lignes.clear();
  etat.sirets.clear();
  etat.registre.clear();
  etat.lectures = [];
  etat.alertes = [];
  etat.argent.clear();
  etat.pieces = [];
  etat.erreurPieces = null;
  vi.clearAllMocks();
  etat.erreurFindMany = null;
});

describe("controle du registre des apporteurs", () => {
  it("active : silence, ligne écrite", async () => {
    ajouter("a1");
    etat.registre.set("123456789", ACTIVE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.alertes).toHaveLength(0);
    expect(etat.lignes.get("a1")?.etat).toBe("active");
  });

  it("fermée une fois : pas d'alerte", async () => {
    ajouter("a1");
    etat.registre.set("123456789", FERMEE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.alertes).toHaveLength(0);
    expect(etat.lignes.get("a1")).toMatchObject({ etat: "fermee", consecutifs: 1 });
  });

  it("fermée deux fois : une alerte, et pas une seconde au troisième contrôle", async () => {
    ajouter("a1");
    etat.registre.set("123456789", FERMEE);
    await controlerRegistreApporteurs(MAINT);
    ligne("a1", { ...(etat.lignes.get("a1") as Partial<Ligne>), dernierControleAt: jours(8) });
    await controlerRegistreApporteurs(MAINT);
    expect(etat.alertes).toHaveLength(1);
    expect(etat.alertes[0]).toMatchObject({ code: "apporteur_registre_ferme", niveau: "critique" });
    ligne("a1", { ...(etat.lignes.get("a1") as Partial<Ligne>), dernierControleAt: jours(8) });
    await controlerRegistreApporteurs(MAINT);
    expect(etat.alertes).toHaveLength(1);
    expect(etat.lignes.get("a1")?.consecutifs).toBe(3);
  });

  it("introuvable compte comme fermée", async () => {
    ajouter("a1");
    ligne("a1", { etat: "introuvable", consecutifs: 1, dernierControleAt: jours(8) });
    etat.registre.set("123456789", INTROUVABLE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.alertes).toHaveLength(1);
  });

  it("introuvable + justificatif conforme : ligne écrite, aucune alerte", async () => {
    ajouter("a1");
    etat.pieces.push(conforme("a1"));
    ligne("a1", { etat: "introuvable", consecutifs: 1, dernierControleAt: jours(8) });
    etat.registre.set("123456789", INTROUVABLE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.alertes).toHaveLength(0);
    expect(etat.lignes.get("a1")).toMatchObject({ etat: "introuvable", consecutifs: 2 });
  });

  it("fermée malgré un justificatif conforme : l'alerte reste", async () => {
    ajouter("a1");
    etat.pieces.push(conforme("a1"));
    ligne("a1", { etat: "fermee", consecutifs: 1, dernierControleAt: jours(8) });
    etat.registre.set("123456789", FERMEE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.alertes).toHaveLength(1);
  });

  it("indisponible : rien n'est écrit, on retente", async () => {
    ajouter("a1");
    await controlerRegistreApporteurs(MAINT);
    expect(etat.lignes.size).toBe(0);
    expect(etat.alertes).toHaveLength(0);
  });

  it("retour à active : la ligne repasse active, aucune alerte", async () => {
    ajouter("a1");
    ligne("a1", { etat: "fermee", consecutifs: 2, dernierControleAt: jours(8) });
    etat.registre.set("123456789", ACTIVE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.lignes.get("a1")).toMatchObject({ etat: "active", consecutifs: 1 });
    expect(etat.alertes).toHaveLength(0);
  });

  it("plafond de 50 par passage", async () => {
    for (let i = 0; i < 60; i++) ajouter(`a${i}`);
    etat.registre.set("123456789", ACTIVE);
    await controlerRegistreApporteurs(MAINT);
    expect(PLAFOND_CONTROLES).toBe(50);
    expect(etat.lectures).toHaveLength(50);
  });

  it("les plus anciens d'abord ; un contrôle de moins de 7 jours est laissé", async () => {
    for (let i = 0; i < 52; i++) ajouter(`a${i}`);
    for (let i = 0; i < 52; i++) ligne(`a${i}`, { dernierControleAt: jours(10 + i) });
    ligne("a0", { dernierControleAt: jours(2) });
    etat.registre.set("123456789", ACTIVE);
    await controlerRegistreApporteurs(MAINT);
    // a51 (le plus ancien) est lu ; a0 (2 jours) ne l'est pas ; a2 et a1 (les plus récents des vieux) restent.
    expect(etat.lignes.get("a51")?.dernierControleAt).toEqual(MAINT);
    expect(etat.lignes.get("a0")?.dernierControleAt).toEqual(jours(2));
    expect(etat.lignes.get("a1")?.dernierControleAt).not.toEqual(MAINT);
  });

  it("un non-signé est ignoré", async () => {
    ajouter("a1", "a_verifier");
    etat.registre.set("123456789", FERMEE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.lectures).toHaveLength(0);
  });

  it("un résilié sans argent est ignoré, avec argent il est contrôlé", async () => {
    ajouter("a1", "resilie");
    ajouter("a2", "resilie", "987654321");
    etat.argent.add("a2");
    etat.registre.set("987654321", ACTIVE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.lectures).toEqual(["siren:987654321"]);
  });

  it("le SIRET est prioritaire sur le SIREN", async () => {
    ajouter("a1");
    etat.sirets.set("a1", "12345678900011");
    etat.registre.set("12345678900011", ACTIVE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.lectures).toEqual(["siret:12345678900011"]);
  });

  it("un seul apporteur contrôlé il y a 2 jours : aucune lecture du registre", async () => {
    ajouter("a1");
    ligne("a1", { dernierControleAt: jours(2) });
    etat.registre.set("123456789", FERMEE);
    expect(await controlerRegistreApporteurs(MAINT)).toBe(0);
    expect(etat.lectures).toHaveLength(0);
    expect(etat.lignes.get("a1")?.dernierControleAt).toEqual(jours(2));
  });

  it("borne des 7 jours : à 7 jours pile il est contrôlé, à 6 jours non", async () => {
    ajouter("a1");
    ajouter("a2", "signe", "987654321");
    ligne("a1", { dernierControleAt: jours(7) });
    ligne("a2", { dernierControleAt: jours(6) });
    etat.registre.set("123456789", ACTIVE);
    etat.registre.set("987654321", ACTIVE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.lectures).toEqual(["siren:123456789"]);
  });

  it("fermée puis introuvable : défaut continu, alerte au 2e contrôle, pas de seconde", async () => {
    ajouter("a1");
    ligne("a1", { etat: "fermee", consecutifs: 1, dernierControleAt: jours(8) });
    etat.registre.set("123456789", INTROUVABLE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.alertes).toHaveLength(1);
    expect(etat.lignes.get("a1")).toMatchObject({ etat: "introuvable", consecutifs: 2 });
    ligne("a1", { ...(etat.lignes.get("a1") as Partial<Ligne>), dernierControleAt: jours(8) });
    etat.registre.set("123456789", FERMEE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.alertes).toHaveLength(1);
  });

  it("table absente (P2021) : le passage rend 0 sans lire le registre", async () => {
    ajouter("a1");
    etat.erreurFindMany = { code: "P2021" };
    expect(await controlerRegistreApporteurs(MAINT)).toBe(0);
    expect(etat.lectures).toHaveLength(0);
  });

  it("table absente (P2021) : la liste de la page est vide", async () => {
    etat.erreurFindMany = { code: "P2021" };
    expect(await listerRegistreEnDefaut()).toEqual([]);
  });

  it("une autre erreur de base est relevée, par le passage comme par la liste", async () => {
    etat.erreurFindMany = { code: "P1001" };
    await expect(controlerRegistreApporteurs(MAINT)).rejects.toMatchObject({ code: "P1001" });
    await expect(listerRegistreEnDefaut()).rejects.toMatchObject({ code: "P1001" });
  });
});

describe("justificatif d'immatriculation conforme : le critère", () => {
  it("interroge avec le where exact de la preuve d'immatriculation", async () => {
    etat.pieces.push(conforme("a1"));
    await justificatifsImmatriculationConformes(["a1", "a2"]);
    expect(prisma.pieceApporteur.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.pieceApporteur.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          apporteurId: { in: ["a1", "a2"] },
          type: "immatriculation",
          statut: "conforme",
          remplaceeAt: null,
          verifieeAt: { not: null },
          purgeeAt: null,
        },
      }),
    );
  });

  it.each([
    ["rib conforme", { type: "rib" }],
    ["immatriculation déposée", { statut: "deposee" }],
    ["à retransmettre", { statut: "a_retransmettre" }],
    ["non vérifiée", { verifieeAt: null }],
    ["purgée", { purgeeAt: new Date("2026-12-02T10:00:00Z") }],
    ["remplacée", { remplaceeAt: new Date("2026-12-02T10:00:00Z") }],
  ])("%s : pas de validation", async (_n, over) => {
    etat.pieces.push(conforme("a1", over as Partial<Piece>));
    expect((await justificatifsImmatriculationConformes(["a1"])).size).toBe(0);
  });

  it("pièce conforme : date de vérification, sans repli sur le dépôt", async () => {
    etat.pieces.push(conforme("a1"));
    expect((await justificatifsImmatriculationConformes(["a1"])).get("a1")).toEqual(VERIFIEE);
  });

  it("lecture en erreur : signalée, aucune validation", async () => {
    etat.erreurPieces = new Error("boom");
    expect((await justificatifsImmatriculationConformes(["a1"])).size).toBe(0);
    expect(signalerErreurReseau).toHaveBeenCalledWith(
      "contrôle registre : lecture du justificatif",
      etat.erreurPieces,
    );
  });

  it("fuseau : 2026-12-04T23:30:00Z s'affiche 05/12/2026", () => {
    expect(libelleValideSurJustificatif(new Date("2026-12-04T23:30:00Z"))).toBe(
      "Validé sur justificatif (05/12/2026)",
    );
  });

  it("deux introuvables dont un seul a la pièce : un seul validé", async () => {
    etat.pieces.push(conforme("a1"));
    const v = await validesSurJustificatif(["a1", "a2"]);
    expect([...v.keys()]).toEqual(["a1"]);
  });

  it("SIRET présent : pas de validation sur pièce", async () => {
    etat.pieces.push(conforme("a1"));
    etat.sirets.set("a1", "12345678900012");
    expect((await validesSurJustificatif(["a1"])).size).toBe(0);
  });

  it("SIRET présent + introuvable + pièce conforme : l'alerte est conservée", async () => {
    ajouter("a1");
    etat.pieces.push(conforme("a1"));
    etat.sirets.set("a1", "12345678900012");
    ligne("a1", { etat: "introuvable", consecutifs: 1, dernierControleAt: jours(8) });
    etat.registre.set("12345678900012", INTROUVABLE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.alertes).toHaveLength(1);
  });

  it("pièce non vérifiée + introuvable : l'alerte part", async () => {
    ajouter("a1");
    etat.pieces.push(conforme("a1", { verifieeAt: null }));
    ligne("a1", { etat: "introuvable", consecutifs: 1, dernierControleAt: jours(8) });
    etat.registre.set("123456789", INTROUVABLE);
    await controlerRegistreApporteurs(MAINT);
    expect(etat.alertes).toHaveLength(1);
  });
});

describe("message d'alerte « introuvable »", () => {
  it("annonce le paiement en attente, sans suspension des commissions ni des avenants", async () => {
    ajouter("a1");
    ligne("a1", { etat: "introuvable", consecutifs: 1, dernierControleAt: jours(8) });
    etat.registre.set("123456789", INTROUVABLE);
    await controlerRegistreApporteurs(MAINT);
    const message = String((etat.alertes[0] as { message: string }).message);
    expect(message).toContain("Le paiement reste en attente tant que l'immatriculation");
    expect(message).not.toMatch(/suspendues/);
  });
});
