// Retirer du réseau / Remettre / Supprimer définitivement (2026-10-07).
//
// Ce qui est figé :
//   · RETIRER n'efface rien et désactive le lien (versionLien + 1) ; un signé est averti ;
//   · REMETTRE crée un nouveau lien (versionLien + 1), sans rien envoyer ;
//   · SUPPRIMER n'est permis que pour un dossier jamais signé, sans commission, sans
//     présentation ni filleul ; les contrôles sont refaits dans la transaction ; la fiche
//     candidat reste ; le journal garde une ligne ;
//   · avant la migration, la table absente se lit comme « personne n'est retiré ».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ERASED_PLACEHOLDER } from "@/lib/rgpd-erase";

const p = vi.hoisted(() => ({
  retraitFindMany: vi.fn(),
  retraitFindUnique: vi.fn(),
  retraitCreate: vi.fn(),
  retraitDeleteMany: vi.fn(),
  apporteurFindUnique: vi.fn(),
  apporteurUpdate: vi.fn(),
  apporteurDelete: vi.fn(),
  apporteurDeleteMany: vi.fn(),
  pieceDeleteMany: vi.fn(),
  pieceUpdateMany: vi.fn(),
  contenuUpdateMany: vi.fn(),
  contenuDeleteMany: vi.fn(),
  retraitUpdateMany: vi.fn(),
  changementEmailUpdateMany: vi.fn(),
  presentationUpdateMany: vi.fn(),
  retraitUpsert: vi.fn(),
  retraitUpdate: vi.fn(),
  apporteurUpdateMany: vi.fn(),
  submissionFindFirst: vi.fn(),
  submissionEcriture: vi.fn(),
  verrou: vi.fn(),
  ordre: [] as string[],
  journal: vi.fn(),
}));

// La trace durable est jugée sur Postgres (`tests/integration/emails-manuels/trace-durable.spec.ts`).
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTrace: async () => [],
  preparerTraces: async () => [],
  ecrireTrace: async () => {},
  operationsTrace: () => [],
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => {
  const client = {
    apporteurReseauRetrait: {
      findMany: p.retraitFindMany,
      findUnique: p.retraitFindUnique,
      create: p.retraitCreate,
      deleteMany: p.retraitDeleteMany,
      updateMany: p.retraitUpdateMany,
      upsert: p.retraitUpsert,
      update: p.retraitUpdate,
    },
    apporteurReseau: {
      findUnique: (...a: unknown[]) => {
        p.ordre.push("lecture");
        return p.apporteurFindUnique(...a);
      },
      update: p.apporteurUpdate,
      delete: p.apporteurDelete,
      deleteMany: p.apporteurDeleteMany,
      updateMany: p.apporteurUpdateMany,
    },
    // Changements d'adresse e-mail (plan 2026-12-12) : neutralisés dans la même transaction, jamais supprimés.
    siteSetting: { updateMany: async () => ({ count: 0 }), findUnique: async () => null },
    apporteurChangementEmail: { updateMany: p.changementEmailUpdateMany },
    presentationContact: { updateMany: p.presentationUpdateMany },
    pieceApporteur: { deleteMany: p.pieceDeleteMany, updateMany: p.pieceUpdateMany },
    pieceApporteurContenu: { deleteMany: p.contenuDeleteMany, updateMany: p.contenuUpdateMany },
    // 🔴 La fiche CANDIDAT ne doit JAMAIS être écrite : toute écriture lève dans ce test.
    submission: {
      findFirst: p.submissionFindFirst,
      delete: p.submissionEcriture,
      deleteMany: p.submissionEcriture,
      update: p.submissionEcriture,
      updateMany: p.submissionEcriture,
    },
    activityLog: { create: p.journal },
    $queryRaw: (...a: unknown[]) => {
      p.ordre.push("verrou");
      return p.verrou(...a);
    },
    $transaction: (f: (tx: unknown) => unknown) => f(client),
  };
  return { prisma: client };
});

import {
  idsRetires,
  refusSuppression,
  remettreDansLeReseau,
  retirerDuReseau,
  supprimerDefinitivement,
  type EtatSuppression,
} from "../retrait";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const VIERGE: EtatSuppression = {
  statut: "dossier_en_cours",
  signeParApporteurAt: null,
  signeParSocieteAt: null,
  commissions: 0,
  presentations: 0,
  filleuls: 0,
  ficheCandidat: true,
};

function dossier(over: Partial<EtatSuppression> & { pieces?: number } = {}) {
  const e = { ...VIERGE, ...over };
  return {
    id: ID,
    statut: e.statut,
    prenom: "Claire",
    nom: "Durand",
    emailHash: "h-claire",
    submissionId: "sub-1",
    signeParApporteurAt: e.signeParApporteurAt,
    signeParSocieteAt: e.signeParSocieteAt,
    _count: {
      commissions: e.commissions,
      presentations: e.presentations,
      filleuls: e.filleuls,
      pieces: over.pieces ?? 2,
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  p.ordre.length = 0;
  p.apporteurUpdate.mockResolvedValue({ id: ID });
  p.apporteurDeleteMany.mockResolvedValue({ count: 1 });
  p.apporteurUpdateMany.mockResolvedValue({ count: 1 });
  p.retraitUpdateMany.mockResolvedValue({ count: 1 });
  p.changementEmailUpdateMany.mockResolvedValue({ count: 0 });
  p.pieceUpdateMany.mockResolvedValue({ count: 2 });
  p.submissionFindFirst.mockResolvedValue({ id: "sub-1" });
  p.submissionEcriture.mockRejectedValue(new Error("ÉCRITURE INTERDITE sur la fiche candidat"));
  p.verrou.mockResolvedValue([]);
});

describe("refusSuppression", () => {
  it("un dossier vierge peut être supprimé", () => {
    expect(refusSuppression(VIERGE)).toBeNull();
  });
  it.each([
    ["signé par l'apporteur", { signeParApporteurAt: new Date() }],
    ["contresigné", { signeParSocieteAt: new Date() }],
    ["à vérifier (signé)", { statut: "a_verifier" }],
    ["résilié", { statut: "resilie" }],
    ["avec une commission", { commissions: 1 }],
    ["avec une entreprise présentée", { presentations: 1 }],
    ["parrain d'un filleul", { filleuls: 1 }],
    ["SANS fiche candidat (le contact serait perdu)", { ficheCandidat: false }],
  ])("%s : refusé, avec une phrase qui renvoie à la bonne voie", (_c, over) => {
    expect(refusSuppression({ ...VIERGE, ...over })).toMatch(
      /Résilier le contrat|Classer le dossier/,
    );
  });
});

describe("retirer du réseau", () => {
  it("crée la ligne de retrait, désactive le lien, journalise — et n'efface rien", async () => {
    p.apporteurFindUnique.mockResolvedValue({ id: ID, statut: "dossier_en_cours" });
    p.retraitFindUnique.mockResolvedValue(null);
    const r = await retirerDuReseau(ID, "adm-1", "Sans suite.");
    expect(r.ok).toBe(true);
    expect(p.retraitCreate).toHaveBeenCalledWith({
      data: { apporteurId: ID, retirePar: "adm-1", motif: "Sans suite." },
    });
    expect(p.apporteurUpdate.mock.calls[0]![0].data).toEqual({ versionLien: { increment: 1 } });
    expect(p.journal.mock.calls[0]![0].data).toMatchObject({
      adminUserId: "adm-1",
      action: "apporteur.retire_du_reseau",
      targetId: ID,
    });
    expect(p.apporteurDelete).not.toHaveBeenCalled();
    expect(p.pieceDeleteMany).not.toHaveBeenCalled();
  });

  it("déjà retirée : refus, rien ne bouge", async () => {
    p.apporteurFindUnique.mockResolvedValue({ id: ID, statut: "dossier_en_cours" });
    p.retraitFindUnique.mockResolvedValue({ apporteurId: ID });
    expect((await retirerDuReseau(ID, "adm-1", "Sans suite.")).ok).toBe(false);
    expect(p.apporteurUpdate).not.toHaveBeenCalled();
  });
});

describe("classer un dossier déjà remis, deux clics en même temps", () => {
  it("le second clic ne trouve plus la ligne remise : refus, ni nouveau lien ni journal", async () => {
    p.apporteurFindUnique.mockResolvedValue({ id: ID, statut: "dossier_en_cours" });
    p.retraitFindUnique.mockResolvedValue({ apporteurId: ID, remisLe: new Date() });
    p.retraitUpdateMany.mockResolvedValue({ count: 0 });
    const r = await retirerDuReseau(ID, "adm-1", "Sans suite.");
    expect(r).toMatchObject({ ok: false, message: "Ce dossier est déjà classé." });
    expect(p.retraitUpdateMany.mock.calls[0]![0].where).toEqual({
      apporteurId: ID,
      remisLe: { not: null },
    });
    expect(p.apporteurUpdate).not.toHaveBeenCalled();
    expect(p.journal).not.toHaveBeenCalled();
  });
});

describe("remettre dans le réseau", () => {
  it("date la remise (aucune suppression) et crée un NOUVEAU lien (versionLien + 1), sans envoi", async () => {
    const r = await remettreDansLeReseau(ID, "adm-1");
    expect(r).toMatchObject({ ok: true });
    expect(r.message).toMatch(/n'a pas été envoyé/);
    expect(p.retraitDeleteMany).not.toHaveBeenCalled();
    const u = p.retraitUpdateMany.mock.calls[0]![0];
    expect(u.where).toEqual({ apporteurId: ID, remisLe: null });
    expect(u.data).toMatchObject({ remisPar: "adm-1" });
    expect(u.data.remisLe).toBeInstanceOf(Date);
    expect(p.apporteurUpdate.mock.calls[0]![0].data).toEqual({ versionLien: { increment: 1 } });
    expect(p.journal.mock.calls[0]![0].data.action).toBe("apporteur.remis_dans_le_reseau");
  });

  it("fiche non retirée : refus", async () => {
    p.retraitUpdateMany.mockResolvedValue({ count: 0 });
    expect((await remettreDansLeReseau(ID, "adm-1")).ok).toBe(false);
    expect(p.apporteurUpdate).not.toHaveBeenCalled();
  });
});

describe("remettre puis retirer (plan 39-2 : une seule ligne, jamais supprimée)", () => {
  it("retirer → remettre → retirer : la ligne est mise à jour, aucune suppression, idsRetires juste à chaque étape", async () => {
    // Une seule ligne de classement, comme la clé primaire `apporteurId`.
    let ligne: { apporteurId: string; remisLe: Date | null } | null = null;
    p.apporteurFindUnique.mockResolvedValue({ id: ID, statut: "dossier_en_cours", effaceLe: null });
    p.retraitFindUnique.mockImplementation(async () => ligne);
    p.retraitCreate.mockImplementation(async () => {
      ligne = { apporteurId: ID, remisLe: null };
    });
    p.retraitUpdateMany.mockImplementation(
      async (a: { where: { remisLe: null | { not: null } }; data: { remisLe: Date | null } }) => {
        // `remisLe: null` : la remise ; `{ not: null }` : le reclassement d'une ligne remise.
        if (!ligne || (a.where.remisLe === null) !== (ligne.remisLe === null)) return { count: 0 };
        ligne.remisLe = a.data.remisLe;
        return { count: 1 };
      },
    );
    p.retraitFindMany.mockImplementation(async (a: { where: { remisLe: null } }) =>
      ligne && (a.where.remisLe !== null || !ligne.remisLe) && !ligne.remisLe
        ? [{ apporteurId: ID }]
        : [],
    );

    expect((await idsRetires()).size).toBe(0);
    expect((await retirerDuReseau(ID, "adm-1", "Sans suite.")).ok).toBe(true);
    expect([...(await idsRetires())]).toEqual([ID]);
    expect((await remettreDansLeReseau(ID, "adm-1")).ok).toBe(true);
    expect((await idsRetires()).size).toBe(0);
    expect((await retirerDuReseau(ID, "adm-1", "Sans suite, encore.")).ok).toBe(true);
    expect([...(await idsRetires())]).toEqual([ID]);

    expect(p.retraitDeleteMany).not.toHaveBeenCalled();
    expect(p.apporteurDelete).not.toHaveBeenCalled();
    expect(p.apporteurDeleteMany).not.toHaveBeenCalled();
    expect(p.retraitUpdateMany.mock.calls[1]![0].data).toMatchObject({
      remisLe: null,
      remisPar: null,
    });
  });
});

describe("dossier effacé (plan 39-2, §3.3 c point 4)", () => {
  const LE = new Date("2026-12-03T10:00:00Z");

  it("remettreDansLeReseau refuse un dossier effacé, avec un message clair, sans rien écrire", async () => {
    p.apporteurFindUnique.mockResolvedValue({ effaceLe: LE });
    const r = await remettreDansLeReseau(ID, "adm-1");
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/effacé le .*03\/12\/2026.*ne peut pas être remis/);
    expect(p.retraitUpdateMany).not.toHaveBeenCalled();
    expect(p.apporteurUpdate).not.toHaveBeenCalled();
    expect(p.journal).not.toHaveBeenCalled();
  });

  it("refusSuppression : un dossier effacé ne s'efface pas deux fois", () => {
    expect(refusSuppression({ ...VIERGE, effaceLe: LE })).toMatch(/déjà effacé le 03\/12\/2026/);
  });
});

describe("effacer le dossier (neutralisation, aucune suppression)", () => {
  it("dossier vierge, nom retapé : données vidées, pièces neutralisées, classement upserté, journal", async () => {
    p.apporteurFindUnique.mockResolvedValue(dossier());
    const r = await supprimerDefinitivement(ID, "adm-1", "  claire DURAND ");
    expect(r.ok).toBe(true);
    expect(r.message).not.toMatch(/définitiv/i);
    expect(p.pieceDeleteMany).not.toHaveBeenCalled();
    expect(p.apporteurDeleteMany).not.toHaveBeenCalled();
    expect(p.retraitDeleteMany).not.toHaveBeenCalled();
    expect(p.contenuDeleteMany).not.toHaveBeenCalled();
    // octets vidés, pièces marquées purgées
    const c = p.contenuUpdateMany.mock.calls[0]![0];
    expect(c.where).toEqual({ piece: { apporteurId: ID } });
    expect(Buffer.isBuffer(c.data.octets) && c.data.octets.length === 0).toBe(true);
    const pi = p.pieceUpdateMany.mock.calls[0]![0];
    expect(pi.where).toEqual({ apporteurId: ID, purgeeAt: null });
    expect(pi.data).toMatchObject({ nomFichier: ERASED_PLACEHOLDER, libelle: null });
    expect(pi.data.purgeeAt).toBeInstanceOf(Date);
    // dossier neutralisé, sous les mêmes conditions que l'ancienne suppression
    const d = p.apporteurUpdateMany.mock.calls[0]![0];
    expect(d.where).toMatchObject({
      id: ID,
      effaceLe: null,
      signeParApporteurAt: null,
      signeParSocieteAt: null,
    });
    expect(d.data).toMatchObject({
      prenom: ERASED_PLACEHOLDER,
      nom: ERASED_PLACEHOLDER,
      email: ERASED_PLACEHOLDER,
      emailHash: `erased:${ID}`,
      submissionId: null,
      telephone: null,
      adresse: null,
      iban: null,
      siren: null,
      parrainId: null,
      dernierMessage: null,
      noteInterne: null,
      statut: "refuse",
      versionLien: { increment: 1 },
    });
    expect(d.data.effaceLe).toBeInstanceOf(Date);
    expect(d.data.refuseAt).toBeInstanceOf(Date);
    // changements d'adresse e-mail : adresses, empreintes et masques vidés, la ligne GARDÉE (updateMany, jamais de suppression)
    const ce = p.changementEmailUpdateMany.mock.calls[0]![0];
    expect(ce.where).toEqual({ apporteurId: ID, effaceAt: null });
    expect(ce.data).toMatchObject({
      ancienEmail: null,
      nouvelEmail: null,
      ancienEmailHash: null,
      nouvelEmailHash: null,
      ancienMasque: "[effacé]",
      nouveauMasque: "[effacé]",
    });
    expect(ce.data.effaceAt).toBeInstanceOf(Date);
    // marque de classement : upsert, remisLe remis à nul
    const up = p.retraitUpsert.mock.calls[0]![0];
    expect(up.where).toEqual({ apporteurId: ID });
    expect(up.update).toMatchObject({
      remisLe: null,
      remisPar: null,
      motif: "Dossier effacé (jamais engagé)",
    });
    expect(up.create).toMatchObject({ apporteurId: ID, motif: "Dossier effacé (jamais engagé)" });
    // fiche candidat intacte (toute écriture aurait levé)
    expect(p.submissionEcriture).not.toHaveBeenCalled();
    const j = p.journal.mock.calls[0]![0].data;
    expect(j).toMatchObject({ action: "apporteur.dossier_efface", targetId: ID });
    expect(JSON.stringify(j.changes)).not.toMatch(/Claire|Durand/);
    expect(j.changes).toMatchObject({ submissionId: "sub-1", piecesNeutralisees: 2 });
  });

  it("« présenté par » : le lien revient à la candidature, il n'est pas perdu", async () => {
    p.apporteurFindUnique.mockResolvedValue(dossier());
    await supprimerDefinitivement(ID, "admin-1", "Claire Durand");
    expect(p.presentationUpdateMany).toHaveBeenCalledWith({
      where: { presenteId: ID, submissionId: { not: null } },
      data: { presenteId: null },
    });
  });

  it("🔴 la ligne est VERROUILLÉE (FOR UPDATE) AVANT d'être relue et contrôlée", async () => {
    p.apporteurFindUnique.mockResolvedValue(dossier());
    await supprimerDefinitivement(ID, "adm-1", "Claire Durand");
    expect(p.ordre.slice(0, 2)).toEqual(["verrou", "lecture"]);
    expect(String((p.verrou.mock.calls[0]![0] as string[]).join("?"))).toMatch(/FOR UPDATE/);
  });

  it("🔴 signé ENTRE le contrôle et l'effacement : count = 0 → refus, pas de journal", async () => {
    p.apporteurFindUnique.mockResolvedValue(dossier());
    p.apporteurUpdateMany.mockResolvedValue({ count: 0 });
    const r = await supprimerDefinitivement(ID, "adm-1", "Claire Durand");
    expect(r).toMatchObject({ ok: false });
    expect(r.message).toMatch(/vient de changer/);
    expect(p.journal).not.toHaveBeenCalled();
    expect(p.changementEmailUpdateMany).not.toHaveBeenCalled();
  });

  it("🔴 SANS fiche candidat : refus, rien n'est écrit", async () => {
    p.apporteurFindUnique.mockResolvedValue({ ...dossier(), submissionId: null });
    const r = await supprimerDefinitivement(ID, "adm-1", "Claire Durand");
    expect(r).toMatchObject({ ok: false });
    expect(r.message).toMatch(/perdre/);
    expect(p.apporteurUpdateMany).not.toHaveBeenCalled();
    expect(p.pieceUpdateMany).not.toHaveBeenCalled();
  });

  it("fiche candidat EFFACÉE (art. 17) : traitée comme absente, refus", async () => {
    p.apporteurFindUnique.mockResolvedValue(dossier());
    p.submissionFindFirst.mockResolvedValue(null);
    expect((await supprimerDefinitivement(ID, "adm-1", "Claire Durand")).ok).toBe(false);
    expect(p.submissionFindFirst.mock.calls[0]![0].where).toEqual({ id: "sub-1", deletedAt: null });
    expect(p.apporteurUpdateMany).not.toHaveBeenCalled();
  });

  it.each([
    { commissions: 1 },
    { presentations: 1 },
    { filleuls: 1 },
    { signeParApporteurAt: new Date() },
  ])("%o : refusé, rien n'est écrit", async (over) => {
    p.apporteurFindUnique.mockResolvedValue(dossier(over));
    expect((await supprimerDefinitivement(ID, "adm-1", "Claire Durand")).ok).toBe(false);
    expect(p.apporteurUpdateMany).not.toHaveBeenCalled();
    expect(p.pieceUpdateMany).not.toHaveBeenCalled();
  });

  it("nom mal retapé : rien n'est écrit", async () => {
    p.apporteurFindUnique.mockResolvedValue(dossier());
    const r = await supprimerDefinitivement(ID, "adm-1", "Claire");
    expect(r).toMatchObject({ ok: false });
    expect(p.apporteurUpdateMany).not.toHaveBeenCalled();
  });
});

describe("garde statique", () => {
  it("retrait.ts ne contient aucun delete / deleteMany", () => {
    const src = readFileSync(join(__dirname, "..", "retrait.ts"), "utf8")
      .split("\n")
      .filter((l) => !l.trim().startsWith("//") && !l.trim().startsWith("*"))
      .join("\n");
    expect(src).not.toMatch(/\.(deleteMany|delete)\(/);
  });
});

describe("avant la migration", () => {
  it("table absente (P2021) : personne n'est retiré, rien ne lève", async () => {
    p.retraitFindMany.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    expect((await idsRetires()).size).toBe(0);
  });
  it("toute autre erreur remonte", async () => {
    p.retraitFindMany.mockRejectedValue(new Error("base injoignable"));
    await expect(idsRetires()).rejects.toThrow("base injoignable");
  });
});
