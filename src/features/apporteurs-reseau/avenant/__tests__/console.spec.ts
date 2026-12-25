import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  apporteur: null as Record<string, unknown> | null,
  ligneActive: null as Record<string, unknown> | null,
  creerProposition: vi.fn(),
  avenantActif: vi.fn(),
  updateMany: vi.fn(),
  envoyer: vi.fn(),
  urlDossier: vi.fn(),
  findUnique: vi.fn(),
  findFirstAvenant: vi.fn(),
  findManyAvenant: vi.fn(),
  findManyApporteur: vi.fn(),
  pieces: vi.fn(),
  bloquee: vi.fn(),
}));

vi.mock("../../registre-apporteur-actif", () => ({
  entrepriseApporteurBloquee: (...a: unknown[]) => h.bloquee(...a),
}));
vi.mock("../pieces", () => ({
  piecesDeLAvenantEnregistre: (...a: unknown[]) => h.pieces(...a),
}));

vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/r2-storage", () => ({ getObjectBufferR2: vi.fn() }));
vi.mock("../depot", () => {
  class AvenantErreur extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  }
  return {
    AvenantErreur,
    STATUTS_ACTIFS: ["propose", "accepte", "enregistre"],
    STATUTS_EN_COURS: ["propose", "accepte"],
    avenantActif: (...a: unknown[]) => h.avenantActif(...a),
    creerProposition: (...a: unknown[]) => h.creerProposition(...a),
  };
});
vi.mock("../../envois", () => ({ envoyer: (...a: unknown[]) => h.envoyer(...a) }));
vi.mock("../../jeton", () => ({ urlDossier: (...a: unknown[]) => h.urlDossier(...a) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: (...a: unknown[]) => h.findUnique(...a),
      findMany: (...a: unknown[]) => h.findManyApporteur(...a),
    },
    apporteurAvenant: {
      findFirst: (...a: unknown[]) => h.findFirstAvenant(...a),
      findMany: (...a: unknown[]) => h.findManyAvenant(...a),
      updateMany: (...a: unknown[]) => h.updateMany(...a),
    },
  },
}));

import {
  estDossierEssai,
  estEligibleAvenant,
  lireAvenantPourLaConsole,
  lireAvenantsDesApporteurs,
  lireEligiblesAvenant,
  proposerAvenant,
  relancerAvenant,
  relancePossible,
  retirerPropositionAvenant,
  enregistrerAcceptationAvenant,
  versionSignee,
  dateEffetEnToutesLettres,
} from "../console";
import {
  EMPREINTES_CONTRAT_2_8_AVEC_CLAUSE_TRANSITOIRE,
  TEXTE_AVENANT_2_8,
  TEXTE_AVENANT_SHA256,
  TEXTE_CONTRAT_SHA256,
  VERSION_AVENANT_CIBLE,
  sha256Texte,
} from "../console-texte";
import { CONTRAT_V2_MARKDOWN, CONTRAT_VERSION } from "../../contrat-v2";

const ID = "6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f";
const LIEN = "https://exemple.test/apporteur/dossier/6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f/JETON";

const apporteurEligible = (over: Record<string, unknown> = {}) => ({
  id: ID,
  statut: "signe",
  signeParSocieteAt: new Date("2026-10-05T00:00:00Z"),
  resilieAt: null,
  siren: "123456789",
  signatureApporteur: { version: "2.6" },
  prenom: "Camille",
  nom: "Durand",
  email: "camille@exemple.fr",
  versionLien: 1,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.apporteur = null;
  h.ligneActive = null;
  h.urlDossier.mockReturnValue(LIEN);
  h.bloquee.mockResolvedValue(false);
  h.envoyer.mockResolvedValue("envoye");
  h.creerProposition.mockResolvedValue({ id: "L1", statut: "propose", numero: 1 });
  h.avenantActif.mockImplementation(async () => h.ligneActive);
  h.updateMany.mockResolvedValue({ count: 1 });
  h.findUnique.mockImplementation(async () => h.apporteur);
  h.findFirstAvenant.mockResolvedValue(null);
  h.findManyAvenant.mockResolvedValue([]);
  h.findManyApporteur.mockResolvedValue([]);
  h.pieces.mockResolvedValue({
    ok: true,
    pieces: [
      { filename: "Avenant.pdf", r2Key: "k/avenant", contentType: "application/pdf" },
      { filename: "Contrat.pdf", r2Key: "k/contrat", contentType: "application/pdf" },
      { filename: "Preuve.pdf", r2Key: "k/preuve", contentType: "application/pdf" },
    ],
  });
});

describe("texte figé de l'avenant", () => {
  it("les deux empreintes sont des SHA-256 (64 hex) du texte attendu", () => {
    expect(TEXTE_AVENANT_SHA256).toBe(sha256Texte(TEXTE_AVENANT_2_8));
    expect(TEXTE_AVENANT_SHA256).toMatch(/^[0-9a-f]{64}$/);
    expect(TEXTE_CONTRAT_SHA256).toMatch(/^[0-9a-f]{64}$/);
    expect(TEXTE_CONTRAT_SHA256).not.toBe(TEXTE_AVENANT_SHA256);
  });

  it("le modèle non rempli est exactement le texte validé (empreinte figée)", () => {
    expect(TEXTE_AVENANT_SHA256).toBe(
      "4c95404ca561be1a190680cf26b5c6b2bde16656c3b702defa8e020254febd14",
    );
  });

  it("porte l'exception 4.2 des présentations encore en attente", () => {
    expect(TEXTE_AVENANT_2_8).toContain(
      "**4.2 — Exception : les présentations encore en attente.**",
    );
    expect(TEXTE_AVENANT_2_8).toContain("**n'est pas encore confirmée**");
    expect(TEXTE_AVENANT_2_8).toContain("premier rendez-vous tenu");
    expect(TEXTE_AVENANT_2_8).toContain("au moins 30 jours");
  });

  it("reprend le titre et les parties du texte validé, sans figer 2.6 en dur", () => {
    expect(TEXTE_AVENANT_2_8).toContain(
      "Avenant n° 1 — passage au contrat d'apporteur d'affaires version 2.8",
    );
    expect(TEXTE_AVENANT_2_8).toContain(
      "**AXION IA SAS**, société par actions simplifiée au capital de 1 000 €",
    );
    expect(TEXTE_AVENANT_2_8).toContain("{{VERSION_SIGNEE}}");
    expect(TEXTE_AVENANT_2_8).not.toMatch(/\b2\.6\b/);
  });

  it("l'empreinte figée du contrat ne suit pas une retouche silencieuse du texte", () => {
    // Figée en dur dans `console-texte.ts` : toute retouche du contrat casse ici, au lieu de
    // retirer sans bruit la clause transitoire de la liste des contrats qui la portent.
    expect(sha256Texte(CONTRAT_V2_MARKDOWN)).toBe(
      "d8884a8145c20fefe432dfffe860d0b7016a118800b126ade4623755b889663c",
    );
  });

  it("le modèle de contrat 2.8 enregistré porte la clause 13.5", () => {
    expect(CONTRAT_V2_MARKDOWN).toContain(
      "Par exception, les présentations encore en attente d'attribution",
    );
    expect(EMPREINTES_CONTRAT_2_8_AVEC_CLAUSE_TRANSITOIRE).toContain(TEXTE_CONTRAT_SHA256);
  });

  it("la version cible de l'avenant est bien celle du contrat", () => {
    expect(VERSION_AVENANT_CIBLE).toBe(CONTRAT_VERSION);
  });
});

describe("éligibilité à l'avenant 2.8", () => {
  it("actif, contresigné, version 2.6, non résilié, pas un dossier d'essai : éligible", () => {
    expect(estEligibleAvenant(apporteurEligible())).toBe(true);
  });

  it("refuse un dossier pas encore contresigné (a_verifier)", () => {
    expect(estEligibleAvenant(apporteurEligible({ statut: "a_verifier" }))).toBe(false);
  });

  it("refuse sans contresignature", () => {
    expect(estEligibleAvenant(apporteurEligible({ signeParSocieteAt: null }))).toBe(false);
  });

  it("refuse un résilié", () => {
    expect(
      estEligibleAvenant(apporteurEligible({ resilieAt: new Date("2026-11-01T00:00:00Z") })),
    ).toBe(false);
  });

  it.each(["2.8", "2.10"])("refuse une version déjà ≥ 2.8 (%s)", (version) => {
    expect(estEligibleAvenant(apporteurEligible({ signatureApporteur: { version } }))).toBe(false);
  });

  it("refuse une signature sans version lisible", () => {
    expect(estEligibleAvenant(apporteurEligible({ signatureApporteur: {} }))).toBe(false);
    expect(estEligibleAvenant(apporteurEligible({ signatureApporteur: null }))).toBe(false);
  });

  it("refuse un dossier d'essai (SIREN de la Société, espaces ou non)", () => {
    expect(estDossierEssai("108018631")).toBe(true);
    expect(estDossierEssai("108 018 631")).toBe(true);
    expect(estDossierEssai(null)).toBe(false);
    expect(estEligibleAvenant(apporteurEligible({ siren: "108018631" }))).toBe(false);
  });
});

describe("version signée", () => {
  it("normalise et lit la version de la signature", () => {
    expect(versionSignee({ version: "2.6" })).toBe("2.6");
    expect(versionSignee({ version: "2.6.0" })).toBe("2.6");
    expect(versionSignee({})).toBeNull();
    expect(versionSignee(null)).toBeNull();
  });
});

describe("relance J+14", () => {
  const jour = (n: number) => new Date(2026, 10, n, 12, 0, 0);
  it("possible à partir du 14e jour, pas avant, jamais deux fois", () => {
    expect(relancePossible(jour(1), null, jour(15))).toBe(true);
    expect(relancePossible(jour(1), null, jour(14))).toBe(false);
    expect(relancePossible(jour(1), jour(10), jour(15))).toBe(false);
  });
});

describe("proposer l'avenant (un apporteur)", () => {
  it("crée la ligne avec le texte figé et met l'e-mail « proposé » en file", async () => {
    h.apporteur = apporteurEligible();
    const r = await proposerAvenant(ID);
    expect(r).toMatchObject({ ok: true });
    expect(h.creerProposition).toHaveBeenCalledWith({
      apporteurId: ID,
      versionCible: "2.8",
      versionDepart: "2.6",
      texteAvenant: TEXTE_AVENANT_2_8,
      texteAvenantSha256: TEXTE_AVENANT_SHA256,
      texteContratSha256: TEXTE_CONTRAT_SHA256,
    });
    const e = h.envoyer.mock.calls[0]![0];
    expect(e.gabarit).toBe("apporteur-avenant-propose");
    expect(e.entityType).toBe("ApporteurReseau");
    expect(e.entityId).toBe(ID);
    expect(e.destinataire).toBe("camille@exemple.fr");
    expect(e.payload).toMatchObject({
      prenom: "Camille",
      versionSignee: "2.6",
      gabaritRepli: "apporteur-lien-espace",
      lien: LIEN,
      lienAvenant: `${LIEN}/avenant`,
      origine: "console",
    });
  });

  it("lit l'identifiant de l'apporteur : le lien de l'e-mail en dépend", async () => {
    // La base ne rend que les champs demandés : sans `id` dans la sélection, le lien plantait.
    h.findUnique.mockImplementation(async (a: { select: Record<string, boolean> }) =>
      Object.fromEntries(Object.entries(apporteurEligible()).filter(([k]) => a.select[k])),
    );
    const r = await proposerAvenant(ID);
    expect(r).toMatchObject({ ok: true });
    expect(h.urlDossier).toHaveBeenCalledWith(ID, 1);
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });

  it("refuse un apporteur non éligible, sans rien écrire ni envoyer", async () => {
    h.apporteur = apporteurEligible({ signatureApporteur: { version: "2.8" } });
    expect(await proposerAvenant(ID)).toMatchObject({ ok: false });
    expect(h.creerProposition).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("traduit une ligne déjà active en refus clair", async () => {
    h.apporteur = apporteurEligible();
    const { AvenantErreur } = await import("../depot");
    h.creerProposition.mockRejectedValue(new AvenantErreur("deja_actif", "déjà actif"));
    const r = await proposerAvenant(ID);
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toMatch(/déjà actif/i);
  });
});

describe("retirer une proposition", () => {
  it("passe une proposition en attente à « retire » par écriture conditionnelle, sans rien envoyer", async () => {
    h.ligneActive = { id: "L1", statut: "propose", proposeAt: new Date(), relanceAt: null };
    const r = await retirerPropositionAvenant(ID);
    expect(r).toEqual({ ok: true, message: "Proposition retirée : vous pouvez la refaire." });
    expect(h.updateMany).toHaveBeenCalledWith({
      where: { id: "L1", statut: "propose" },
      data: { statut: "retire" },
    });
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("refuse un statut « enregistre » ou une absence de ligne, message exact", async () => {
    h.ligneActive = { id: "L1", statut: "enregistre", proposeAt: new Date(), relanceAt: null };
    expect(await retirerPropositionAvenant(ID)).toEqual({
      ok: false,
      message: "Aucune proposition en attente à retirer.",
    });
    h.ligneActive = null;
    expect(await retirerPropositionAvenant(ID)).toEqual({
      ok: false,
      message: "Aucune proposition en attente à retirer.",
    });
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("course : updateMany ne touche aucune ligne → refus, message exact", async () => {
    h.ligneActive = { id: "L1", statut: "propose", proposeAt: new Date(), relanceAt: null };
    h.updateMany.mockResolvedValue({ count: 0 });
    expect(await retirerPropositionAvenant(ID)).toEqual({
      ok: false,
      message: "Aucune proposition en attente à retirer.",
    });
  });

  it("après retrait, une re-proposition crée une nouvelle ligne (numéro + 1) et un nouvel envoi", async () => {
    h.apporteur = apporteurEligible();
    h.creerProposition
      .mockResolvedValueOnce({ id: "L1", statut: "propose", numero: 1 })
      .mockResolvedValueOnce({ id: "L2", statut: "propose", numero: 2 });

    // Proposition initiale (ligne n° 1).
    expect(await proposerAvenant(ID)).toMatchObject({ ok: true });

    // Retrait de la proposition encore en attente : plus aucune ligne active.
    h.ligneActive = { id: "L1", statut: "propose", proposeAt: new Date(), relanceAt: null };
    expect(await retirerPropositionAvenant(ID)).toEqual({
      ok: true,
      message: "Proposition retirée : vous pouvez la refaire.",
    });
    h.ligneActive = null;

    // Re-proposition : nouvelle ligne n° 2, nouvel e-mail.
    expect(await proposerAvenant(ID)).toMatchObject({ ok: true });
    expect(h.creerProposition).toHaveBeenCalledTimes(2);
    await expect(h.creerProposition.mock.results[1]!.value).resolves.toMatchObject({ numero: 2 });
    expect(h.envoyer).toHaveBeenCalledTimes(2);
    expect(h.envoyer.mock.calls[1]![0].gabarit).toBe("apporteur-avenant-propose");
  });
});

describe("relancer l'avenant", () => {
  const proposeAt = new Date("2026-11-01T00:00:00Z");

  it("à J+14, une seule fois : pose relanceAt et envoie « relance »", async () => {
    h.apporteur = apporteurEligible();
    h.ligneActive = { id: "L1", statut: "propose", proposeAt, relanceAt: null };
    const r = await relancerAvenant(ID, new Date("2026-11-16T00:00:00Z"));
    expect(r).toMatchObject({ ok: true });
    expect(h.updateMany).toHaveBeenCalledWith({
      where: { id: "L1", statut: "propose", relanceAt: null },
      data: { relanceAt: new Date("2026-11-16T00:00:00Z") },
    });
    expect(h.envoyer.mock.calls[0]![0].gabarit).toBe("apporteur-avenant-relance");
  });

  it("avant J+14 : refus", async () => {
    h.apporteur = apporteurEligible();
    h.ligneActive = { id: "L1", statut: "propose", proposeAt, relanceAt: null };
    expect(await relancerAvenant(ID, new Date("2026-11-14T00:00:00Z"))).toMatchObject({
      ok: false,
    });
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("déjà relancée ou statut autre que propose : refus", async () => {
    h.apporteur = apporteurEligible();
    h.ligneActive = {
      id: "L1",
      statut: "propose",
      proposeAt,
      relanceAt: new Date("2026-11-16T00:00:00Z"),
    };
    expect(await relancerAvenant(ID, new Date("2026-11-20T00:00:00Z"))).toMatchObject({
      ok: false,
    });
    h.ligneActive = { id: "L1", statut: "accepte", proposeAt, relanceAt: null };
    expect(await relancerAvenant(ID, new Date("2026-11-20T00:00:00Z"))).toMatchObject({
      ok: false,
    });
  });
});

describe("enregistrer l'acceptation", () => {
  const maintenant = new Date("2026-11-28T10:00:00Z");
  const ligneAcceptee = { id: "L1", statut: "accepte", pdfCle: "avenants/L1.pdf" };

  it("accepte → enregistre, date d'effet fixée, e-mail « acceptation enregistrée » avec jobId", async () => {
    h.apporteur = apporteurEligible();
    h.ligneActive = ligneAcceptee;
    const r = await enregistrerAcceptationAvenant(ID, maintenant);
    expect(r).toMatchObject({ ok: true });
    expect(h.updateMany).toHaveBeenCalledWith({
      where: { id: "L1", statut: "accepte", enregistreAt: null },
      data: { statut: "enregistre", enregistreAt: maintenant },
    });
    const e = h.envoyer.mock.calls[0]![0];
    expect(e.gabarit).toBe("apporteur-avenant-enregistre");
    expect(e.jobId).toBe("apporteur-avenant-enregistre-L1");
    expect(e.payload.dateEffet).toBe(dateEffetEnToutesLettres(maintenant));
  });

  it("joint réellement les trois pièces (avenant, contrat 2.8, preuve), exigées", async () => {
    h.apporteur = apporteurEligible();
    h.ligneActive = ligneAcceptee;
    await enregistrerAcceptationAvenant(ID, maintenant);
    const e = h.envoyer.mock.calls[0]![0];
    expect(e.attachments.map((p: { r2Key: string }) => p.r2Key)).toEqual([
      "k/avenant",
      "k/contrat",
      "k/preuve",
    ]);
    expect(e.attachments.some((p: { facultative?: boolean }) => p.facultative)).toBe(false);
    expect(h.pieces).toHaveBeenCalledWith(ID, ligneAcceptee);
  });

  it("une pièce introuvable : rien n'est réservé, rien ne part, échec visible", async () => {
    h.apporteur = apporteurEligible();
    h.ligneActive = ligneAcceptee;
    h.pieces.mockResolvedValue({
      ok: false,
      message: "Acceptation NON enregistrée : preuve manquante",
    });
    const r = await enregistrerAcceptationAvenant(ID, maintenant);
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toMatch(/NON enregistrée/);
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("double clic : une seule réservation, un seul envoi", async () => {
    h.apporteur = apporteurEligible();
    h.ligneActive = ligneAcceptee;
    h.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const premier = await enregistrerAcceptationAvenant(ID, maintenant);
    const second = await enregistrerAcceptationAvenant(ID, maintenant);
    expect(premier).toMatchObject({ ok: true });
    expect(second).toMatchObject({ ok: false });
    expect((second as { message: string }).message).toMatch(/déjà enregistré/i);
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });

  it("si la notification par e-mail échoue, remet l'état d'avant et renvoie ok:false", async () => {
    h.apporteur = apporteurEligible();
    h.ligneActive = ligneAcceptee;
    h.envoyer.mockResolvedValue("indisponible");
    const r = await enregistrerAcceptationAvenant(ID, maintenant);
    expect(r.ok).toBe(false);
    expect((r as { message: string }).message).toMatch(/notification par e-mail/i);
    expect(h.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: "L1", statut: "enregistre", enregistreAt: maintenant },
      data: { statut: "accepte", enregistreAt: null },
    });
  });

  it("refuse sans PDF, sans écrire ni envoyer", async () => {
    h.apporteur = apporteurEligible();
    h.ligneActive = { id: "L1", statut: "accepte", pdfCle: null };
    const r = await enregistrerAcceptationAvenant(ID, maintenant);
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toMatch(/PDF de l'avenant manque/i);
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("sans ligne au statut accepte : refus", async () => {
    h.apporteur = apporteurEligible();
    h.ligneActive = { id: "L1", statut: "propose", pdfCle: "avenants/L1.pdf" };
    expect(await enregistrerAcceptationAvenant(ID)).toMatchObject({ ok: false });
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});

describe("lectures de la console", () => {
  it("lireAvenantPourLaConsole rend l'éligibilité et la dernière ligne", async () => {
    h.apporteur = apporteurEligible();
    h.findFirstAvenant.mockResolvedValue({
      id: "L1",
      statut: "propose",
      numero: 1,
      proposeAt: new Date("2026-11-01T00:00:00Z"),
      relanceAt: null,
      accepteAt: null,
      enregistreAt: null,
      preuve: null,
      pdfCle: null,
    });
    const vue = await lireAvenantPourLaConsole(ID, new Date("2026-11-20T00:00:00Z"));
    expect(vue?.eligibilite).toBe(true);
    expect(vue?.versionSignee).toBe("2.6");
    expect(vue?.ligne?.statut).toBe("propose");
    expect(vue?.relancePossible).toBe(true);
    expect(vue?.enregistrable).toBe(false);
  });

  it("lireEligiblesAvenant ne garde que les éligibles", async () => {
    h.findManyApporteur.mockResolvedValue([
      { ...apporteurEligible(), id: "A1" },
      { ...apporteurEligible(), id: "A2", signatureApporteur: { version: "2.8" } },
      { ...apporteurEligible(), id: "A3", siren: "108018631" },
    ]);
    const r = await lireEligiblesAvenant();
    expect(r.map((x) => x.id)).toEqual(["A1"]);
  });

  it("lireEligiblesAvenant exclut ceux qui ont déjà un avenant actif (proposé, accepté, enregistré)", async () => {
    h.findManyApporteur.mockResolvedValue([
      { ...apporteurEligible(), id: "A1" },
      { ...apporteurEligible(), id: "A2" },
      { ...apporteurEligible(), id: "A3" },
    ]);
    h.findManyAvenant.mockResolvedValue([
      { apporteurId: "A1", statut: "propose" },
      { apporteurId: "A2", statut: "accepte" },
    ]);
    const r = await lireEligiblesAvenant();
    expect(r.map((x) => x.id)).toEqual(["A3"]);
    // La lecture ne retient que les statuts ACTIFS de l'avenant.
    expect(h.findManyAvenant).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ statut: { in: ["propose", "accepte", "enregistre"] } }),
        select: { apporteurId: true },
      }),
    );
  });

  it("lireAvenantsDesApporteurs pose « à relancer » sur une proposition J+14", async () => {
    h.findManyAvenant.mockResolvedValue([
      {
        apporteurId: "A1",
        statut: "propose",
        proposeAt: new Date("2026-11-01T00:00:00Z"),
        relanceAt: null,
      },
      {
        apporteurId: "A2",
        statut: "enregistre",
        proposeAt: new Date("2026-11-01T00:00:00Z"),
        relanceAt: null,
      },
    ]);
    const r = await lireAvenantsDesApporteurs(["A1", "A2"], new Date("2026-11-20T00:00:00Z"));
    expect(r["A1"]).toEqual({ statut: "propose", relancePossible: true });
    expect(r["A2"]).toEqual({ statut: "enregistre", relancePossible: false });
  });

  it("lireAvenantsDesApporteurs : deux lignes, la ligne en cours l'emporte quel que soit l'ordre de lecture", async () => {
    const deja = {
      apporteurId: "A1",
      proposeAt: new Date("2026-11-01T00:00:00Z"),
      relanceAt: null,
    };
    const un = { ...deja, statut: "enregistre" };
    const deux = { ...deja, statut: "propose" };
    for (const ordre of [
      [un, deux],
      [deux, un],
    ]) {
      h.findManyAvenant.mockResolvedValue(ordre);
      const r = await lireAvenantsDesApporteurs(["A1"], new Date("2026-11-20T00:00:00Z"));
      expect(r["A1"]).toEqual({ statut: "propose", relancePossible: true });
    }
    expect(h.findManyAvenant.mock.calls.at(-1)?.[0]).toMatchObject({
      orderBy: { numero: "desc" },
    });
  });
});

describe("enregistrer l'acceptation : entreprise fermée au registre public", () => {
  const maintenant = new Date("2026-11-28T10:00:00Z");
  const ligneAcceptee = { id: "L1", statut: "accepte", pdfCle: "avenants/L1.pdf" };
  const MESSAGE =
    "Acceptation non enregistrée : l'entreprise de l'apporteur n'est plus active au registre public (ou le registre n'a pas pu être lu).";

  it("fermée : ni lecture des pièces, ni réservation, ni e-mail", async () => {
    h.apporteur = apporteurEligible();
    h.ligneActive = ligneAcceptee;
    h.bloquee.mockResolvedValue(true);
    const r = await enregistrerAcceptationAvenant(ID, maintenant);
    expect(r).toEqual({ ok: false, message: MESSAGE });
    expect(h.pieces).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("lecture en panne : même refus, rien n'est écrit", async () => {
    h.apporteur = apporteurEligible();
    h.ligneActive = ligneAcceptee;
    h.bloquee.mockRejectedValue(new Error("base indisponible"));
    const r = await enregistrerAcceptationAvenant(ID, maintenant);
    expect(r).toEqual({ ok: false, message: MESSAGE });
    expect(h.pieces).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});
