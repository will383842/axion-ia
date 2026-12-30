import { beforeEach, describe, expect, it, vi } from "vitest";

// Dossier public, côté données : lien mal formé, antivirus obligatoire, pièces purgées,
// registre muet, réouverture d'un dossier refusé. Prisma et ClamAV sont remplacés.
vi.mock("server-only", () => ({}));

const { analyserOctets } = vi.hoisted(() => ({ analyserOctets: vi.fn() }));
vi.mock("@/server/careers/clamav", () => ({
  analyserOctets: (...a: unknown[]) => analyserOctets(...a),
}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string | null) => (v === null ? null : `enc:${v}`),
  decryptPii: (v: string | null) => (v ? v.replace(/^enc:/, "") : null),
  // Pièces chiffrées au repos (07/10) : une enveloppe reconnaissable, ici sans vraie clé.
  ENTETE_OCTETS_V1: Buffer.from("AXB1"),
  chiffrerOctetsPii: (b: Buffer) => Buffer.concat([Buffer.from("AXB1"), b]),
  dechiffrerOctetsPii: (b: Buffer) => b.subarray(4),
}));
const { alerteInterne } = vi.hoisted(() => ({ alerteInterne: vi.fn(async () => true) }));
vi.mock("../alerte-interne", () => ({
  alerteInterne: (...a: unknown[]) => (alerteInterne as (...x: unknown[]) => unknown)(...a),
}));
// Message à l'équipe (« fichier accepté, à contrôler ») : simulé.
vi.mock("@/server/securite/alertes", () => ({ actives: () => false, envoyer: vi.fn() }));
const { signaler } = vi.hoisted(() => ({ signaler: vi.fn() }));
vi.mock("../signaler", () => ({ signalerErreurReseau: (...a: unknown[]) => signaler(...a) }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));

// Retrait du réseau (2026-10-07).
const { retraitDe, argentEnJeu } = vi.hoisted(() => ({
  retraitDe: vi.fn(async () => null as Date | null),
  argentEnJeu: vi.fn(async () => false),
}));
vi.mock("../retrait", () => ({
  retraitDe: (...a: unknown[]) => retraitDe(...(a as [])),
  argentEnJeu: (...a: unknown[]) => argentEnJeu(...(a as [])),
}));

const { p, tx } = vi.hoisted(() => {
  const p = {
    apporteurFindUnique: vi.fn(),
    apporteurUpdate: vi.fn(),
    apporteurCreate: vi.fn(),
    pieceFindMany: vi.fn(),
    pieceUpdateMany: vi.fn(),
    pieceCreate: vi.fn(),
    contenuDeleteMany: vi.fn(),
    contenuCreate: vi.fn(),
    journalCreate: vi.fn(),
    submissionFindUnique: vi.fn(),
  };
  const tx = {
    pieceApporteur: {
      findMany: p.pieceFindMany,
      updateMany: p.pieceUpdateMany,
      create: p.pieceCreate,
    },
    activityLog: { create: p.journalCreate },
    pieceApporteurContenu: { deleteMany: p.contenuDeleteMany, create: p.contenuCreate },
    apporteurReseau: { findUnique: async () => ({ statut: "signe" }), update: p.apporteurUpdate },
  };
  return { p, tx };
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    ...tx,
    activityLog: { create: p.journalCreate, findMany: async () => [] },
    apporteurAvenant: { findMany: async () => [] },
    apporteurReseau: {
      findUnique: (...a: unknown[]) => p.apporteurFindUnique(...a),
      findMany: async (...a: unknown[]) => {
        const r = await p.apporteurFindUnique(...a);
        return r ? [r] : [];
      },
      update: (...a: unknown[]) => p.apporteurUpdate(...a),
      create: (...a: unknown[]) => p.apporteurCreate(...a),
    },
    submission: { findUnique: (...a: unknown[]) => p.submissionFindUnique(...a) },
    // SIRET de l'établissement (2026-10-08) : aucun dans ces scénarios.
    apporteurReseauSiret: {
      findUnique: async () => null,
      findMany: async () => [],
      upsert: async () => ({}),
      deleteMany: async () => ({ count: 0 }),
    },
    $transaction: async (f: (t: typeof tx) => unknown) => f(tx),
  },
}));

import {
  alerterAntivirusIndisponible,
  deposerPiece,
  reinitialiserAlerteAntivirus,
  enregistrerActivite,
  enregistrerDeclarations,
  lireDossierParLien,
  ouvrirDossierDepuisCandidature,
} from "../donnees";
import {
  jetonDossier,
  jetonDossierValide,
  lienDossierBienForme,
  urlDossierExemple,
} from "../jeton";
import { CLE_REGISTRE_INDISPONIBLE, CLE_REGISTRE_RAISON } from "../signature-regles";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE"; // 43 caractères
const PDF = new TextEncoder().encode("%PDF-1.4\n...");

beforeEach(() => {
  vi.clearAllMocks();
  p.pieceUpdateMany.mockResolvedValue({ count: 0 });
  p.pieceFindMany.mockResolvedValue([]);
  p.pieceCreate.mockResolvedValue({ id: "piece-neuve" });
  analyserOctets.mockResolvedValue({ issue: "sain" });
});

describe("D7 : lien tronqué ou mal formé", () => {
  it("n'interroge JAMAIS la base avant d'avoir validé l'UUID et le jeton", async () => {
    for (const [id, jeton] of [
      ["6f1c2a3b-4d5e-4f60", JETON],
      [ID, "trop-court"],
      ["n importe quoi", JETON],
      [ID, `${JETON}x`],
      ["", ""],
    ] as const) {
      expect(await lireDossierParLien(id, jeton)).toBeNull();
    }
    expect(p.apporteurFindUnique).not.toHaveBeenCalled();
  });

  it("un lien bien formé passe, la validation sert de pré-filtre", () => {
    expect(lienDossierBienForme(ID, JETON)).toBe(true);
    expect(lienDossierBienForme(ID.toUpperCase(), JETON)).toBe(true);
    expect(lienDossierBienForme(ID.slice(0, 30), JETON)).toBe(false);
    expect(lienDossierBienForme(ID, JETON.slice(1))).toBe(false);
  });

  it("D6 : le lien d'exemple de l'aperçu a la forme d'un lien mais n'est pas valide", () => {
    const url = urlDossierExemple();
    expect(url).toMatch(/\/apporteur\/dossier\/[0-9a-f-]{36}\/x{43}$/);
    const [, id, jeton] = /dossier\/([^/]+)\/([^/]+)$/.exec(url)!;
    expect(lienDossierBienForme(id!, jeton!)).toBe(true);
    expect(jetonDossierValide(id!, 1, jeton!)).toBe(false);
  });
});

describe("antivirus : un fichier infecté est refusé, une panne ne refuse plus l'apporteur", () => {
  const MUET = { issue: "indisponible", raison: "délai dépassé" };
  const ADMIN = { adminId: "55555555-5555-4555-8555-555555555555" };

  it("apporteur, antivirus muet : la pièce est enregistrée et marquée « à contrôler »", async () => {
    analyserOctets.mockResolvedValue(MUET);
    p.pieceCreate.mockResolvedValue({ id: ID });
    expect(await deposerPiece(ID, "rib", "rib.pdf", PDF)).toEqual({ ok: true });
    expect(p.contenuCreate).toHaveBeenCalledTimes(1);
    expect(p.journalCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "securite.fichier.a_controler",
        targetType: "PieceApporteur",
        targetId: ID,
      }),
    });
  });

  it("console, antivirus muet : le dépôt reste refusé, rien n'est écrit", async () => {
    analyserOctets.mockResolvedValue(MUET);
    const r = await deposerPiece(ID, "rib", "rib.pdf", PDF, null, ADMIN);
    expect((r as { message: string }).message).toContain("Réessayez dans un instant");
    expect(p.pieceCreate).not.toHaveBeenCalled();
    expect(p.contenuCreate).not.toHaveBeenCalled();
  });

  it("antivirus muet : Williams est prévenu UNE fois par 15 minutes, sans donnée personnelle", async () => {
    reinitialiserAlerteAntivirus();
    signaler.mockClear();
    analyserOctets.mockResolvedValue({ issue: "indisponible", raison: "délai dépassé" });
    await deposerPiece(ID, "rib", "rib.pdf", PDF);
    await deposerPiece(ID, "rib", "rib.pdf", PDF);
    expect(signaler).toHaveBeenCalledTimes(1);
    expect(signaler.mock.calls[0]![0]).toBe("antivirus indisponible");
    expect(JSON.stringify(signaler.mock.calls[0])).not.toContain(ID);
    expect(alerterAntivirusIndisponible(Date.now() + 16 * 60 * 1000)).toBe(true);
    expect(signaler).toHaveBeenCalledTimes(2);
  });

  it("antivirus qui lève : même traitement qu'un antivirus muet", async () => {
    analyserOctets.mockRejectedValue(new Error("ECONNREFUSED"));
    p.pieceCreate.mockResolvedValue({ id: ID });
    expect(await deposerPiece(ID, "rib", "rib.pdf", PDF)).toEqual({ ok: true });
    expect(p.journalCreate).toHaveBeenCalledTimes(1);
  });

  it("fichier infecté : refusé avec son propre message", async () => {
    analyserOctets.mockResolvedValue({ issue: "infecte", signature: "Eicar" });
    const r = await deposerPiece(ID, "rib", "rib.pdf", PDF);
    expect((r as { message: string }).message).toContain("antivirus");
    expect(p.pieceCreate).not.toHaveBeenCalled();
  });

  it("verdict sain : la pièce est enregistrée avec son contenu", async () => {
    expect(await deposerPiece(ID, "rib", "rib.pdf", PDF)).toEqual({ ok: true });
    expect(p.contenuCreate).toHaveBeenCalledTimes(1);
    expect(p.journalCreate).not.toHaveBeenCalled();
  });
});

describe("pièce remplacée : l'ancienne version est gardée", () => {
  it("une identité remplacée : ancienne marquée remplacée, contenu non effacé", async () => {
    expect(await deposerPiece(ID, "identite", "cni.pdf", PDF)).toEqual({ ok: true });
    expect(p.contenuDeleteMany).not.toHaveBeenCalled();
    expect(p.pieceUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { apporteurId: ID, type: "identite", remplaceeAt: null },
        data: { remplaceeAt: expect.any(Date) },
      }),
    );
    expect(p.pieceUpdateMany).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: { purgeeAt: expect.any(Date) } }),
    );
  });

  it("un RIB remplacé : même règle", async () => {
    expect(await deposerPiece(ID, "rib", "rib.pdf", PDF)).toEqual({ ok: true });
    expect(p.contenuDeleteMany).not.toHaveBeenCalled();
  });

  it("une attestation de vigilance remplacée n'est pas purgée non plus", async () => {
    await deposerPiece(ID, "vigilance", "attestation.pdf", PDF);
    expect(p.contenuDeleteMany).not.toHaveBeenCalled();
  });
});

describe("D10 : registre muet, le dossier est marqué « à contrôler »", () => {
  const saisie = {
    siren: "732829320",
    denomination: "Ma société",
    adresse: "1 rue des Alpes",
    codeNaf: null,
    statutJuridique: "micro_entrepreneur",
    regimeTva: "franchise_293b" as const,
    numeroTva: null,
    iban: null,
  };

  it("pose le marqueur dans `declarations` sans effacer les cases existantes", async () => {
    p.apporteurFindUnique.mockResolvedValue({ declarations: { dec_1: "2026-10-01" } });
    await enregistrerActivite(ID, { ...saisie, registreIndisponible: true });
    const data = p.apporteurUpdate.mock.calls[0]![0].data;
    expect(data.declarations.dec_1).toBe("2026-10-01");
    expect(typeof data.declarations[CLE_REGISTRE_INDISPONIBLE]).toBe("string");
  });

  it("retire le marqueur quand le registre répond ensuite", async () => {
    p.apporteurFindUnique.mockResolvedValue({
      declarations: { dec_1: "x", [CLE_REGISTRE_INDISPONIBLE]: "2026-10-05" },
    });
    await enregistrerActivite(ID, { ...saisie, registreIndisponible: false });
    expect(p.apporteurUpdate.mock.calls[0]![0].data.declarations).toEqual({ dec_1: "x" });
  });

  const ancienne = { dec_1: "x", _kbis_demande_at: "2026-09-01T00:00:00.000Z" };

  it("lever le marqueur efface l'ancienne date de demande Kbis", async () => {
    p.apporteurFindUnique.mockResolvedValue({
      declarations: { ...ancienne, [CLE_REGISTRE_INDISPONIBLE]: "2026-10-05" },
    });
    await enregistrerActivite(ID, { ...saisie, registreIndisponible: false });
    expect(p.apporteurUpdate.mock.calls[0]![0].data.declarations).toEqual({ dec_1: "x" });
  });

  it("poser un marqueur absent efface l'ancienne date de demande Kbis", async () => {
    p.apporteurFindUnique.mockResolvedValue({ declarations: { ...ancienne } });
    await enregistrerActivite(ID, { ...saisie, registreIndisponible: true });
    expect(p.apporteurUpdate.mock.calls[0]![0].data.declarations).not.toHaveProperty(
      "_kbis_demande_at",
    );
  });

  it("reposer un marqueur déjà présent CONSERVE la date de demande Kbis", async () => {
    p.apporteurFindUnique.mockResolvedValue({
      declarations: { ...ancienne, [CLE_REGISTRE_INDISPONIBLE]: "2026-10-05" },
    });
    await enregistrerActivite(ID, { ...saisie, registreIndisponible: true });
    expect(p.apporteurUpdate.mock.calls[0]![0].data.declarations._kbis_demande_at).toBe(
      "2026-09-01T00:00:00.000Z",
    );
  });

  it("pose la raison (introuvable / indisponible) à côté du marqueur", async () => {
    p.apporteurFindUnique.mockResolvedValue({ declarations: {} });
    await enregistrerActivite(ID, {
      ...saisie,
      registreIndisponible: true,
      registreRaison: "introuvable",
    });
    const d = p.apporteurUpdate.mock.calls[0]![0].data.declarations;
    expect(d[CLE_REGISTRE_RAISON]).toBe("introuvable");
    expect(typeof d[CLE_REGISTRE_INDISPONIBLE]).toBe("string");
  });

  it("raison absente : « indisponible » par défaut", async () => {
    p.apporteurFindUnique.mockResolvedValue({ declarations: {} });
    await enregistrerActivite(ID, { ...saisie, registreIndisponible: true });
    expect(p.apporteurUpdate.mock.calls[0]![0].data.declarations[CLE_REGISTRE_RAISON]).toBe(
      "indisponible",
    );
  });

  it("retire la raison avec le marqueur quand le registre répond", async () => {
    p.apporteurFindUnique.mockResolvedValue({
      declarations: {
        dec_1: "x",
        [CLE_REGISTRE_INDISPONIBLE]: "2026-10-05",
        [CLE_REGISTRE_RAISON]: "introuvable",
      },
    });
    await enregistrerActivite(ID, { ...saisie, registreIndisponible: false });
    expect(p.apporteurUpdate.mock.calls[0]![0].data.declarations).toEqual({ dec_1: "x" });
  });

  it("sans information sur le registre, `declarations` n'est pas touché", async () => {
    await enregistrerActivite(ID, saisie);
    expect(p.apporteurUpdate.mock.calls[0]![0].data).not.toHaveProperty("declarations");
  });

  it("le nom complété (nom d'un seul mot) est chiffré et écrit", async () => {
    await enregistrerActivite(ID, { ...saisie, nom: "Ciccone" });
    expect(p.apporteurUpdate.mock.calls[0]![0].data.nom).toBe("enc:Ciccone");
  });

  it("la signature ne fait pas perdre le marqueur", async () => {
    p.apporteurFindUnique.mockResolvedValue({
      declarations: { [CLE_REGISTRE_INDISPONIBLE]: "2026-10-05T08:00:00.000Z" },
    });
    await enregistrerDeclarations(ID, ["dec_1", "dec_2"]);
    const d = p.apporteurUpdate.mock.calls[0]![0].data.declarations;
    expect(Object.keys(d).sort()).toEqual(["_registre_indisponible", "dec_1", "dec_2"]);
    expect(d[CLE_REGISTRE_INDISPONIBLE]).toBe("2026-10-05T08:00:00.000Z");
  });
});

describe("retrait du réseau (2026-10-07)", () => {
  it("🔴 un lien VALIDE, même recalculé sur la version courante, n'ouvre pas un dossier retiré", async () => {
    const jeton = jetonDossier(ID, 3);
    expect(jeton).not.toBeNull();
    p.apporteurFindUnique.mockResolvedValue({ versionLien: 3 });
    retraitDe.mockResolvedValueOnce(new Date());
    expect(await lireDossierParLien(ID, jeton!)).toBeNull();
    expect(retraitDe).toHaveBeenCalledWith(ID);
  });

  it("🔴 retiré AVEC de l'argent en jeu : la page s'ouvre en MODE RESTREINT (rien n'est confisqué)", async () => {
    const jeton = jetonDossier(ID, 3);
    // Une ligne COMPLÈTE : la même lecture sert au contrôle du lien et à la vue du dossier.
    p.apporteurFindUnique.mockResolvedValue({
      id: ID,
      statut: "signe",
      versionLien: 3,
      prenom: "enc:Claire",
      nom: "enc:Durand",
      email: "enc:claire@exemple.fr",
      telephone: null,
      siren: null,
      denomination: null,
      adresse: null,
      codeNaf: null,
      statutJuridique: null,
      regimeTva: null,
      numeroTva: null,
      iban: null,
      declarations: null,
      dernierMessage: null,
      signeParApporteurAt: new Date(),
      signeParSocieteAt: new Date(),
      contratSigneCle: null,
      pieces: [],
    });
    retraitDe.mockResolvedValueOnce(new Date());
    argentEnJeu.mockResolvedValueOnce(true);
    const vue = await lireDossierParLien(ID, jeton!);
    expect(vue).not.toBeNull();
    expect(vue!.restreint).toBe(true);
    expect(argentEnJeu).toHaveBeenCalledWith(ID);
  });
});

describe("D17 : dossier refusé puis « Retenu » plus tard", () => {
  beforeEach(() => {
    p.submissionFindUnique.mockResolvedValue({
      id: "s1",
      contactName: "enc:Claire Durand",
      contactEmail: "enc:claire@exemple.fr",
      contactPhone: null,
    });
  });

  it("rouvre le dossier avec un NOUVEAU lien et fait redéposer identité et RIB", async () => {
    p.apporteurFindUnique.mockResolvedValue({
      id: ID,
      versionLien: 2,
      prenom: "enc:Claire",
      statut: "refuse",
    });
    p.apporteurUpdate.mockResolvedValue({ versionLien: 3 });
    const r = await ouvrirDossierDepuisCandidature("s1");
    expect(r).toMatchObject({ ok: true, apporteurId: ID, versionLien: 3, prenom: "Claire" });
    const maj = p.apporteurUpdate.mock.calls[0]![0];
    expect(maj.data).toMatchObject({
      statut: "dossier_en_cours",
      refuseAt: null,
      dernierMessage: null,
      versionLien: { increment: 1 },
    });
    expect(p.pieceUpdateMany.mock.calls[0]![0]).toMatchObject({
      where: { apporteurId: ID, type: { in: ["identite", "rib"] }, remplaceeAt: null },
    });
  });

  it("l'aperçu (creer: false) n'écrit rien, même pour un dossier refusé", async () => {
    p.apporteurFindUnique.mockResolvedValue({
      id: ID,
      versionLien: 2,
      prenom: "enc:Claire",
      statut: "refuse",
    });
    const r = await ouvrirDossierDepuisCandidature("s1", { creer: false });
    // 2026-10-07 : l'ancien lien d'un dossier refusé est MORT (404). L'aperçu ne le
    // montre plus : il retombe sur le lien d'exemple (`ferme` absent).
    expect(r).toMatchObject({ ok: false });
    expect(r).not.toHaveProperty("ferme");
    expect(p.apporteurUpdate).not.toHaveBeenCalled();
  });

  it("🔴 dossier RÉSILIÉ : aucun lien (sa page répondrait 404), et la raison est dite", async () => {
    p.apporteurFindUnique.mockResolvedValue({
      id: ID,
      versionLien: 4,
      prenom: "enc:Claire",
      statut: "resilie",
    });
    for (const creer of [true, false]) {
      const r = await ouvrirDossierDepuisCandidature("s1", { creer });
      expect(r).toMatchObject({ ok: false, ferme: true });
      expect((r as { message: string }).message).toMatch(/résilié/);
    }
    expect(p.apporteurUpdate).not.toHaveBeenCalled();
  });

  it("un dossier en cours est rendu tel quel", async () => {
    p.apporteurFindUnique.mockResolvedValue({
      id: ID,
      versionLien: 1,
      prenom: "enc:Claire",
      statut: "dossier_en_cours",
    });
    expect(await ouvrirDossierDepuisCandidature("s1")).toMatchObject({ versionLien: 1 });
    expect(p.apporteurUpdate).not.toHaveBeenCalled();
  });
});

describe("redépôt à l'état « à vérifier » : Williams est prévenu", () => {
  it.each(["identite", "rib", "rc_pro"] as const)(
    "%s : une alerte interne par pièce",
    async (type) => {
      p.apporteurFindUnique.mockResolvedValue({
        statut: "a_verifier",
        prenom: "enc:Claire",
        nom: "enc:Martin",
      });
      expect(await deposerPiece(ID, type, "p.pdf", PDF)).toEqual({ ok: true });
      expect(alerteInterne).toHaveBeenCalledTimes(1);
      const a = (alerteInterne.mock.calls[0] as unknown as [Record<string, unknown>])[0];
      expect(a.jobId).toBe("apporteur-piece-redeposee-piece-neuve");
      expect(a.cibleId).toBe(ID);
      expect(JSON.stringify(a)).not.toMatch(/jeton|AbCdEf/);
    },
  );

  it("dossier en cours : aucune alerte", async () => {
    p.apporteurFindUnique.mockResolvedValue({ statut: "dossier_en_cours", prenom: "x", nom: "y" });
    await deposerPiece(ID, "rib", "p.pdf", PDF);
    expect(alerteInterne).not.toHaveBeenCalled();
  });

  it("une alerte qui lève ne fait pas échouer le dépôt", async () => {
    p.apporteurFindUnique.mockResolvedValue({ statut: "a_verifier", prenom: "x", nom: "y" });
    alerteInterne.mockRejectedValueOnce(new Error("file"));
    expect(await deposerPiece(ID, "rib", "p.pdf", PDF)).toEqual({ ok: true });
  });
});

describe("changement de SIREN : le justificatif Conforme ne vaut plus", () => {
  const saisie = {
    siren: "732829320",
    denomination: "Ma société",
    adresse: "1 rue des Alpes",
    codeNaf: null,
    statutJuridique: "micro_entrepreneur",
    regimeTva: "franchise_293b" as const,
    numeroTva: null,
    iban: null,
  };

  it("SIREN modifié : la pièce immatriculation conforme repasse « deposee », verifieeAt null", async () => {
    p.apporteurFindUnique.mockResolvedValue({ declarations: {}, siren: "552100554" });
    await enregistrerActivite(ID, saisie);
    expect(p.pieceUpdateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        apporteurId: ID,
        type: "immatriculation",
        statut: "conforme",
        remplaceeAt: null,
      }),
      data: { statut: "deposee", verifieeAt: null },
    });
  });

  it("même SIREN : la pièce n'est pas touchée", async () => {
    p.apporteurFindUnique.mockResolvedValue({ declarations: {}, siren: "732829320" });
    await enregistrerActivite(ID, saisie);
    expect(p.pieceUpdateMany).not.toHaveBeenCalled();
  });
});
