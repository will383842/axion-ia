import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Les dépendances serveur de `acceptation.ts` sont remplacées : on teste l'enchaînement
// (lien, statut, cases, empreinte, preuve, PDF, écriture), pas Prisma, R2 ni le rendu PDF.
const h = vi.hoisted(() => ({
  lireDossierParLien: vi.fn(),
  bloquee: vi.fn(),
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  changerStatut: vi.fn(),
  rendreAvenantPdf: vi.fn(),
  uploadToR2: vi.fn(),
  poserContrat: vi.fn(async (..._a: unknown[]) => undefined),
  alerte: vi.fn(async (..._a: unknown[]) => "envoye"),
  AvenantErreur: class AvenantErreur extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
      this.name = "AvenantErreur";
    }
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("../../registre-apporteur-actif", () => ({
  entrepriseApporteurBloquee: (...a: unknown[]) => h.bloquee(...a),
}));
vi.mock("../../donnees", () => ({
  lireDossierParLien: (...a: unknown[]) => h.lireDossierParLien(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAvenant: {
      findFirst: (...a: unknown[]) => h.findFirst(...a),
      findUnique: (...a: unknown[]) => h.findUnique(...a),
    },
  },
}));
vi.mock("../../contrat-pdf", () => ({
  empreinte: (t: string) => createHash("sha256").update(t, "utf8").digest("hex"),
}));
vi.mock("../depot", () => ({
  changerStatut: (...a: unknown[]) => h.changerStatut(...a),
  AvenantErreur: h.AvenantErreur,
}));
vi.mock("../acceptation-pdf", () => ({
  rendreAvenantPdf: (...a: unknown[]) => h.rendreAvenantPdf(...a),
}));
vi.mock("../pieces", () => ({
  poserContratAccepte: (...a: unknown[]) => h.poserContrat(...a),
}));
vi.mock("../../alerte-telegram", () => ({
  alerterAvenantAccepte: (...a: unknown[]) => h.alerte(...a),
}));
vi.mock("@/lib/r2-storage", () => ({
  uploadToR2: (...a: unknown[]) => h.uploadToR2(...a),
}));

import { CONTRAT_V2_MARKDOWN } from "../../contrat-v2";
import { deciderAvenant } from "../acceptation";
import { LIBELLE_REFUS_AVENANT } from "../acceptation-regles";
import { CLES_CASES_AVENANT } from "../acceptation-regles";

const A = "00000000-0000-4000-8000-000000000001";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";
const TEXTE_AVENANT = "| Article | Avant | Après |\n| --- | --- | --- |\n| 7.2 | … | … |";
const SHA = createHash("sha256").update(TEXTE_AVENANT, "utf8").digest("hex");
const SHA_CONTRAT = createHash("sha256").update(CONTRAT_V2_MARKDOWN, "utf8").digest("hex");
const MAINTENANT = new Date("2026-11-28T12:00:00.000Z");

const avenant = (extra: Record<string, unknown> = {}) => ({
  id: "avenant-1",
  apporteurId: A,
  statut: "propose",
  numero: 1,
  versionDepart: "2.6",
  versionCible: "2.8",
  texteAvenant: TEXTE_AVENANT,
  texteAvenantSha256: SHA,
  texteContratSha256: SHA_CONTRAT,
  proposeAt: MAINTENANT,
  ...extra,
});

const dossierSigne = (extra: Record<string, unknown> = {}) => ({
  id: A,
  statut: "signe",
  prenom: "Camille",
  nom: "Test",
  ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.bloquee.mockResolvedValue(false);
  h.lireDossierParLien.mockResolvedValue(dossierSigne());
  h.findFirst.mockResolvedValue(avenant());
  h.changerStatut.mockResolvedValue(avenant({ statut: "accepte" }));
  h.rendreAvenantPdf.mockResolvedValue(Buffer.from("PDF"));
  h.uploadToR2.mockResolvedValue({ key: "cle", etag: null, sizeBytes: 3 });
});

const accepter = (extra: Partial<Parameters<typeof deciderAvenant>[0]> = {}) =>
  deciderAvenant({
    apporteurId: A,
    jeton: JETON,
    decision: "accepte",
    cases: [...CLES_CASES_AVENANT],
    ipHash: "ip-hachee",
    userAgent: "Mozilla/5.0 Chrome/120.0.0.0 Safari/537.36",
    empreinteLue: SHA,
    maintenant: MAINTENANT,
    ...extra,
  });

describe("l'accès", () => {
  it("lien invalide : introuvable, rien n'est lu", async () => {
    h.lireDossierParLien.mockResolvedValue(null);
    const r = await accepter();
    expect(r).toMatchObject({ ok: false, raison: "introuvable" });
    expect(h.findFirst).not.toHaveBeenCalled();
  });

  it("dossier retiré (mode restreint) : introuvable", async () => {
    for (const d of [dossierSigne({ restreint: true })]) {
      h.lireDossierParLien.mockResolvedValue(d);
      expect(await accepter()).toMatchObject({ ok: false, raison: "introuvable" });
    }
  });

  it("dossier non signé : refus", async () => {
    h.lireDossierParLien.mockResolvedValue(dossierSigne({ statut: "dossier_en_cours" }));
    const r = await accepter();
    expect(r).toMatchObject({ ok: false, raison: "refus" });
    expect((r as { message: string }).message).toContain("signé");
  });

  it("aucun avenant (ou avenant retiré) : refus « rien à accepter »", async () => {
    h.findFirst.mockResolvedValue(null);
    expect(await accepter()).toMatchObject({ ok: false, raison: "refus" });
    h.findFirst.mockResolvedValue(avenant({ statut: "retire" }));
    expect(await accepter()).toMatchObject({ ok: false, raison: "refus" });
  });

  it("statut déjà final : refus", async () => {
    for (const statut of ["enregistre", "decline"]) {
      h.findFirst.mockResolvedValue(avenant({ statut }));
      const r = await accepter();
      expect(r).toMatchObject({ ok: false, raison: "refus" });
      expect((r as { message: string }).message).toContain("déjà répondu");
    }
    expect(h.changerStatut).not.toHaveBeenCalled();
  });
});

describe("accepter", () => {
  it("prévient l'équipe une fois l'acceptation écrite, sans donnée personnelle", async () => {
    expect(await accepter()).toEqual({ ok: true, statut: "accepte" });
    expect(h.alerte).toHaveBeenCalledWith({
      avenantId: "avenant-1",
      lienConsole: expect.stringContaining(`apporteurs/${A}?onglet=contrat`),
    });
    expect(JSON.stringify(h.alerte.mock.calls)).not.toContain("Camille");
  });

  it("une alerte en panne n'annule pas l'acceptation", async () => {
    h.alerte.mockRejectedValueOnce(new Error("Telegram muet"));
    expect(await accepter()).toEqual({ ok: true, statut: "accepte" });
  });

  it("refuse si les deux cases ne sont pas cochées", async () => {
    const r = await accepter({ cases: [CLES_CASES_AVENANT[0]!] });
    expect(r).toMatchObject({ ok: false, raison: "refus" });
    expect(h.changerStatut).not.toHaveBeenCalled();
  });

  it("refuse si l'empreinte lue ne correspond pas au texte stocké", async () => {
    const r = await accepter({ empreinteLue: "f".repeat(64) });
    expect(r).toMatchObject({ ok: false, raison: "refus" });
    expect(h.changerStatut).not.toHaveBeenCalled();
  });

  it("refuse si le texte stocké n'est pas intègre (empreinte stockée fausse)", async () => {
    h.findFirst.mockResolvedValue(avenant({ texteAvenantSha256: "e".repeat(64) }));
    const r = await accepter({ empreinteLue: "e".repeat(64) });
    expect(r).toMatchObject({ ok: false, raison: "panne" });
    expect(h.changerStatut).not.toHaveBeenCalled();
  });

  it("refuse si le texte 2.8 a changé depuis la proposition", async () => {
    h.findFirst.mockResolvedValue(avenant({ texteContratSha256: "d".repeat(64) }));
    const r = await accepter();
    expect(r).toMatchObject({ ok: false, raison: "panne" });
    expect((r as { message: string }).message).toContain("mis à jour");
    expect(h.changerStatut).not.toHaveBeenCalled();
  });

  it("accepte : preuve (cases, IP, navigateur, horodatage), PDF sur R2, écriture `accepte`", async () => {
    const r = await accepter();
    expect(r).toEqual({ ok: true, statut: "accepte" });
    expect(h.rendreAvenantPdf).toHaveBeenCalledWith(
      expect.objectContaining({
        texteAvenant: TEXTE_AVENANT,
        versionDepart: "2.6",
        versionCible: "2.8",
      }),
    );
    expect(h.uploadToR2).toHaveBeenCalledWith(
      expect.stringMatching(/^apporteurs\/00000000-0000-4000-8000-000000000001\/avenant-2.8-/),
      Buffer.from("PDF"),
      "application/pdf",
      expect.objectContaining({ sha256: SHA, apporteurId: A }),
    );
    const [id, vers, champs] = h.changerStatut.mock.calls[0] as unknown as [
      string,
      string,
      { preuve: Record<string, unknown>; accepteAt: Date; pdfCle: string },
    ];
    expect(id).toBe("avenant-1");
    expect(vers).toBe("accepte");
    expect(champs.accepteAt).toEqual(MAINTENANT);
    expect(champs.pdfCle).toContain("/avenant-2.8-");
    expect(champs.preuve).toMatchObject({
      cases: [...CLES_CASES_AVENANT],
      ipHash: "ip-hachee",
      navigateur: "Chrome",
      accepteAt: MAINTENANT.toISOString(),
      texteAvenantSha256: SHA,
      texteContratSha256: SHA_CONTRAT,
      versionDepart: "2.6",
      versionCible: "2.8",
    });
    // Le texte REMPLI est figé dans la preuve, avec sa propre empreinte (le texte fictif
    // ci-dessus n'a aucun champ à remplir : le remplissage est l'identité).
    expect(champs.preuve.texteRempli).toBe(TEXTE_AVENANT);
    expect(champs.preuve.texteRempliSha256).toBe(SHA);
  });

  it("au clic d'acceptation, le PDF du contrat 2.8 accepté est conservé (défaut 3)", async () => {
    await accepter();
    expect(h.poserContrat).toHaveBeenCalledWith(A, SHA_CONTRAT, "2.8");
  });

  it("fige le texte REMPLI avec la date réelle du clic et son empreinte", async () => {
    const MODELE = "Accepté le {{DATE_ACCEPTATION}} par {{APPORTEUR_PARTIE}}.";
    const SHA_MODELE = createHash("sha256").update(MODELE, "utf8").digest("hex");
    h.findFirst.mockResolvedValue(
      avenant({ texteAvenant: MODELE, texteAvenantSha256: SHA_MODELE }),
    );
    const r = await accepter({ empreinteLue: SHA_MODELE });
    expect(r).toEqual({ ok: true, statut: "accepte" });

    const rempli = "Accepté le 28 novembre 2026 par Camille TEST.";
    const shaRempli = createHash("sha256").update(rempli, "utf8").digest("hex");
    const [, , champs] = h.changerStatut.mock.calls[0] as unknown as [
      string,
      string,
      { preuve: Record<string, unknown> },
    ];
    expect(champs.preuve.texteRempli).toBe(rempli);
    expect(champs.preuve.texteRempliSha256).toBe(shaRempli);
    // L'empreinte du MODÈLE reste stockée, distincte de celle du texte rempli.
    expect(champs.preuve.texteAvenantSha256).toBe(SHA_MODELE);
    expect(h.rendreAvenantPdf).toHaveBeenCalledWith(
      expect.objectContaining({ texteAvenant: rempli }),
    );
  });
});

describe("garder sa version (decline)", () => {
  it("aucune case, aucun PDF, aucune preuve : écriture `decline` seule", async () => {
    h.changerStatut.mockResolvedValue(avenant({ statut: "decline" }));
    const r = await deciderAvenant({
      apporteurId: A,
      jeton: JETON,
      decision: "decline",
      cases: [],
      ipHash: null,
      userAgent: null,
      empreinteLue: SHA,
      maintenant: MAINTENANT,
    });
    expect(r).toEqual({ ok: true, statut: "decline" });
    expect(h.rendreAvenantPdf).not.toHaveBeenCalled();
    expect(h.uploadToR2).not.toHaveBeenCalled();
    expect(h.changerStatut).toHaveBeenCalledWith("avenant-1", "decline", {});
  });
});

describe("idempotence", () => {
  it("déjà accepté : accepte à nouveau sans écrire", async () => {
    h.findFirst.mockResolvedValue(avenant({ statut: "accepte" }));
    const r = await accepter();
    expect(r).toEqual({ ok: true, statut: "accepte" });
    expect(h.changerStatut).not.toHaveBeenCalled();
    expect(h.rendreAvenantPdf).not.toHaveBeenCalled();
  });

  it("déjà décliné : decline à nouveau sans écrire", async () => {
    h.findFirst.mockResolvedValue(avenant({ statut: "decline" }));
    const r = await deciderAvenant({
      apporteurId: A,
      jeton: JETON,
      decision: "decline",
      cases: [],
      ipHash: null,
      userAgent: null,
      empreinteLue: SHA,
    });
    expect(r).toEqual({ ok: true, statut: "decline" });
    expect(h.changerStatut).not.toHaveBeenCalled();
  });

  it("course perdue (double clic) : une seule écriture, le second rend le même statut", async () => {
    h.changerStatut.mockRejectedValue(new h.AvenantErreur("ligne_changee", "…"));
    h.findUnique.mockResolvedValue(avenant({ statut: "accepte" }));
    const r = await accepter();
    expect(r).toEqual({ ok: true, statut: "accepte" });
    expect(h.changerStatut).toHaveBeenCalledTimes(1);
  });
});

const refuserSansCase = () =>
  deciderAvenant({
    apporteurId: A,
    jeton: JETON,
    decision: "decline",
    cases: [],
    ipHash: null,
    userAgent: null,
    empreinteLue: SHA,
    maintenant: MAINTENANT,
  });

describe("entreprise fermée au registre public", () => {
  it("fermée : « accepte » refusé avec le libellé, aucune écriture", async () => {
    h.bloquee.mockResolvedValue(true);
    const r = await accepter();
    expect(r).toEqual({
      ok: false,
      raison: "refus",
      message: LIBELLE_REFUS_AVENANT.entreprise_inactive,
    });
    expect(h.changerStatut).not.toHaveBeenCalled();
    expect(h.rendreAvenantPdf).not.toHaveBeenCalled();
    expect(h.uploadToR2).not.toHaveBeenCalled();
  });
  it("lecture en panne : refus, rien n'est écrit", async () => {
    h.bloquee.mockRejectedValue(new Error("base indisponible"));
    const r = await accepter();
    expect(r).toMatchObject({
      ok: false,
      raison: "panne",
      message: LIBELLE_REFUS_AVENANT.entreprise_inactive,
    });
    expect(h.changerStatut).not.toHaveBeenCalled();
  });
  it("fermée : « decline » passe toujours", async () => {
    h.bloquee.mockResolvedValue(true);
    h.changerStatut.mockResolvedValue(avenant({ statut: "decline" }));
    expect(await refuserSansCase()).toEqual({ ok: true, statut: "decline" });
    expect(h.bloquee).not.toHaveBeenCalled();
  });
});
