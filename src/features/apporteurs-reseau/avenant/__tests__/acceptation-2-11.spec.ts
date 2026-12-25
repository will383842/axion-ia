/**
 * Acceptation de l'avenant n° 2 (contrat 2.11) côté SERVEUR : trois cases obligatoires, une quatrième FACULTATIVE,
 * chaque case avec son libellé exact et sa valeur dans la preuve, empreintes de l'avenant ET du contrat 2.11
 * vérifiées, clé de PDF distincte de celle du n° 1, et rien d'accepté interrupteur éteint.
 *
 * Mutations qui font rougir : exiger la 4e case (test « facultative ») ; ne pas vérifier l'empreinte du contrat 2.11
 * (test « contrat changé ») ; accepter une ligne 2.11 interrupteur éteint (test « éteint »).
 */
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  allume: true,
  lireDossierParLien: vi.fn(),
  bloquee: vi.fn(),
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  changerStatut: vi.fn(),
  rendreAvenantPdf: vi.fn(),
  uploadToR2: vi.fn(),
  signaler: vi.fn(),
  poserContrat: vi.fn(async (..._a: unknown[]) => undefined),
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
vi.mock("../../interrupteur-contrat-2-11", () => ({ contrat2_11Actif: () => h.allume }));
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
vi.mock("../../signaler", () => ({ signalerErreurReseau: (...a: unknown[]) => h.signaler(...a) }));
vi.mock("@/lib/r2-storage", () => ({
  uploadToR2: (...a: unknown[]) => h.uploadToR2(...a),
}));

import { deciderAvenant } from "../acceptation";
import { LIBELLE_REFUS_AVENANT, type PreuveAvenant } from "../acceptation-regles";
import {
  CASES_AVENANT_2_11,
  TEXTE_AVENANT_2_11,
  TEXTE_AVENANT_2_11_SHA256,
  TEXTE_CONTRAT_2_11_SHA256,
} from "../texte-avenant-2-11";

const A = "00000000-0000-4000-8000-000000000002";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";
const MAINTENANT = new Date("2027-02-10T12:00:00.000Z");
const OBLIGATOIRES = CASES_AVENANT_2_11.filter((c) => c.obligatoire).map((c) => c.cle);
const TOUTES = CASES_AVENANT_2_11.map((c) => c.cle);

const ligne = (extra: Record<string, unknown> = {}) => ({
  id: "avenant-2",
  apporteurId: A,
  statut: "propose",
  numero: 2,
  versionDepart: "2.8",
  versionCible: "2.11",
  texteAvenant: TEXTE_AVENANT_2_11,
  texteAvenantSha256: TEXTE_AVENANT_2_11_SHA256,
  texteContratSha256: TEXTE_CONTRAT_2_11_SHA256,
  proposeAt: MAINTENANT,
  ...extra,
});

const dossier = {
  id: A,
  statut: "signe",
  prenom: "Camille",
  nom: "Essai",
  statutJuridique: "micro_entrepreneur",
  siren: "552100554",
  adresse: "1 rue de l'Essai, 38000 Grenoble",
  signeParSocieteAt: new Date("2026-12-01T10:00:00Z"),
  contratSigneSha256: "c".repeat(64),
};

beforeEach(() => {
  vi.clearAllMocks();
  h.bloquee.mockResolvedValue(false);
  h.allume = true;
  h.lireDossierParLien.mockResolvedValue(dossier);
  h.findFirst.mockResolvedValue(ligne());
  h.changerStatut.mockResolvedValue(ligne({ statut: "accepte" }));
  h.rendreAvenantPdf.mockResolvedValue(Buffer.from("PDF"));
  h.uploadToR2.mockResolvedValue({ key: "cle", etag: null, sizeBytes: 3 });
});

const accepter = (cases: readonly string[], extra: Record<string, unknown> = {}) =>
  deciderAvenant({
    apporteurId: A,
    jeton: JETON,
    decision: "accepte",
    cases,
    ipHash: "ip-hachee",
    userAgent: "Mozilla/5.0 Chrome/120.0.0.0 Safari/537.36",
    empreinteLue: TEXTE_AVENANT_2_11_SHA256,
    maintenant: MAINTENANT,
    ...extra,
  });

const preuveEcrite = (): PreuveAvenant =>
  (h.changerStatut.mock.calls[0]?.[2] as { preuve: PreuveAvenant }).preuve;

describe("avenant n° 2 : les cases", () => {
  it("les trois obligatoires suffisent : la quatrième est facultative", async () => {
    expect(await accepter(OBLIGATOIRES)).toEqual({ ok: true, statut: "accepte" });
    const p = preuveEcrite();
    expect(p.cases).toEqual(OBLIGATOIRES);
    expect(p.casesDetail).toEqual(
      CASES_AVENANT_2_11.map((c) => ({
        cle: c.cle,
        libelle: c.libelle,
        obligatoire: c.obligatoire,
        cochee: c.obligatoire,
      })),
    );
  });

  it("les quatre cochées : la quatrième est notée cochée, avec son libellé exact", async () => {
    expect(await accepter(TOUTES)).toEqual({ ok: true, statut: "accepte" });
    const d = preuveEcrite().casesDetail ?? [];
    expect(d.find((c) => c.cle === "article_22_ter_confirme")).toEqual({
      cle: "article_22_ter_confirme",
      libelle: CASES_AVENANT_2_11[3]?.libelle,
      obligatoire: false,
      cochee: true,
    });
  });

  it("une obligatoire manquante : refus, rien n'est écrit", async () => {
    for (const manquante of OBLIGATOIRES) {
      h.changerStatut.mockClear();
      const r = await accepter([
        ...OBLIGATOIRES.filter((c) => c !== manquante),
        "article_22_ter_confirme",
      ]);
      expect(r).toMatchObject({
        ok: false,
        message: "Cochez les trois cases obligatoires avant d'accepter.",
      });
      expect(h.changerStatut).not.toHaveBeenCalled();
    }
  });

  it("les cases de l'avenant n° 1 ne valent rien pour le n° 2", async () => {
    const r = await accepter(["avenant_lu_moins_favorable", "avenant_accepte_2_8"]);
    expect(r).toMatchObject({ ok: false });
    expect(h.changerStatut).not.toHaveBeenCalled();
  });

  it("la preuve porte l'IP hachée, le navigateur, les empreintes et le texte rempli du n° 2", async () => {
    await accepter(OBLIGATOIRES);
    const p = preuveEcrite();
    expect(p.ipHash).toBe("ip-hachee");
    expect(p.navigateur).toMatch(/Chrome/);
    expect(p.texteAvenantSha256).toBe(TEXTE_AVENANT_2_11_SHA256);
    expect(p.texteContratSha256).toBe(TEXTE_CONTRAT_2_11_SHA256);
    expect(p.versionDepart).toBe("2.8");
    expect(p.versionCible).toBe("2.11");
    expect(p.texteRempli).toContain("Avenant n° 2");
    expect(p.texteRempli).toContain(`\`${TEXTE_CONTRAT_2_11_SHA256}\``);
    expect(p.texteRempli).not.toMatch(/\{\{[A-Z_0-9]+\}\}/);
    expect(p.texteRempliSha256).toBe(createHash("sha256").update(p.texteRempli).digest("hex"));
  });

  it("le PDF du n° 2 a sa propre clé (jamais celle du n° 1)", async () => {
    await accepter(OBLIGATOIRES);
    const cle = h.uploadToR2.mock.calls[0]?.[0] as string;
    expect(cle).toMatch(new RegExp(`^apporteurs/${A}/avenant-2\\.11-\\d+-[0-9a-f]{8}\\.pdf$`));
    expect(h.poserContrat).toHaveBeenCalledWith(
      A,
      TEXTE_CONTRAT_2_11_SHA256,
      "2.11",
      expect.objectContaining({ texte: expect.any(String) }),
    );
  });
});

describe("avenant n° 2 : empreintes", () => {
  it("texte lu différent : refus clair", async () => {
    const r = await accepter(OBLIGATOIRES, { empreinteLue: "0".repeat(64) });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("mis à jour") });
    expect(h.changerStatut).not.toHaveBeenCalled();
  });
  it("contrat 2.11 changé depuis la proposition : refus clair", async () => {
    h.findFirst.mockResolvedValue(ligne({ texteContratSha256: "f".repeat(64) }));
    const r = await accepter(OBLIGATOIRES);
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("mis à jour") });
    expect(h.uploadToR2).not.toHaveBeenCalled();
  });
  it("texte stocké altéré : refus", async () => {
    h.findFirst.mockResolvedValue(ligne({ texteAvenant: `${TEXTE_AVENANT_2_11} ` }));
    expect(await accepter(OBLIGATOIRES)).toMatchObject({ ok: false });
  });
});

describe("avenant n° 2 : refus, double clic, interrupteur", () => {
  it("refuser : aucune case demandée, aucune conséquence", async () => {
    h.changerStatut.mockResolvedValue(ligne({ statut: "decline" }));
    const r = await deciderAvenant({
      apporteurId: A,
      jeton: JETON,
      decision: "decline",
      cases: [],
      ipHash: null,
      userAgent: null,
      empreinteLue: TEXTE_AVENANT_2_11_SHA256,
      maintenant: MAINTENANT,
    });
    expect(r).toEqual({ ok: true, statut: "decline" });
    expect(h.changerStatut).toHaveBeenCalledWith("avenant-2", "decline", {});
  });
  it("double clic : la ligne déjà acceptée rend le même résultat sans réécrire", async () => {
    h.findFirst.mockResolvedValue(ligne({ statut: "accepte" }));
    expect(await accepter(OBLIGATOIRES)).toEqual({ ok: true, statut: "accepte" });
    expect(h.changerStatut).not.toHaveBeenCalled();
    expect(h.uploadToR2).not.toHaveBeenCalled();
  });
  it("course perdue (deux onglets) : idempotent si l'autre a accepté", async () => {
    h.changerStatut.mockRejectedValue(new h.AvenantErreur("ligne_changee", "changé"));
    h.findUnique.mockResolvedValue(ligne({ statut: "accepte" }));
    expect(await accepter(OBLIGATOIRES)).toEqual({ ok: true, statut: "accepte" });
  });
  it("interrupteur éteint : une ligne 2.11 ne s'accepte ni ne se refuse", async () => {
    h.allume = false;
    expect(await accepter(TOUTES)).toMatchObject({
      ok: false,
      message: "Aucune mise à jour de contrat ne vous est actuellement proposée.",
    });
    expect(h.changerStatut).not.toHaveBeenCalled();
  });
});

describe("avenant n° 2 : dossier incomplet au clic", () => {
  it("un champ du dossier manque : refus clair, rien d'écrit, équipe prévenue", async () => {
    // Remplissage impossible : la ligne porte une version de départ que l'avenant n° 2 n'admet pas.
    h.findFirst.mockResolvedValue(ligne({ versionDepart: "2.6" }));
    expect(await accepter(OBLIGATOIRES)).toEqual({
      ok: false,
      raison: "refus",
      message: "Votre dossier est incomplet, écrivez-nous.",
    });
    expect(h.changerStatut).not.toHaveBeenCalled();
    expect(h.uploadToR2).not.toHaveBeenCalled();
    expect(h.rendreAvenantPdf).not.toHaveBeenCalled();
    expect(h.poserContrat).not.toHaveBeenCalled();
    expect(h.signaler).toHaveBeenCalledTimes(1);
  });
  it("dossier complet : aucune alerte", async () => {
    await accepter(OBLIGATOIRES);
    expect(h.signaler).not.toHaveBeenCalled();
  });
});

describe("avenant n° 2 : signé avant la 2.8, avenant n° 1 en vigueur", () => {
  it("le texte figé dit la version signée, portée à la version en vigueur ; empreintes inchangées", async () => {
    h.findFirst.mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
      where["versionCible"] === "2.8"
        ? { versionDepart: "2.6", enregistreAt: new Date("2026-12-20T09:00:00Z") }
        : ligne(),
    );
    expect(await accepter(OBLIGATOIRES)).toEqual({ ok: true, statut: "accepte" });
    const p = preuveEcrite();
    expect(p.texteRempli).toContain(
      "en version 2.6, portée à la version 2.8 par l'avenant n° 1 ayant pris effet le 20 décembre 2026**",
    );
    expect(p.texteRempli).toContain("`" + "c".repeat(64) + "`");
    expect(p.texteAvenantSha256).toBe(TEXTE_AVENANT_2_11_SHA256);
    expect(p.texteContratSha256).toBe(TEXTE_CONTRAT_2_11_SHA256);
    expect(p.texteRempliSha256).toBe(
      createHash("sha256")
        .update(p.texteRempli ?? "")
        .digest("hex"),
    );
    // Le PDF joint est rendu avec ce même texte.
    expect(h.rendreAvenantPdf.mock.calls[0]?.[0].texteAvenant).toBe(p.texteRempli);
  });
  it("sans avenant n° 1 : la version en vigueur seule, comme avant", async () => {
    h.findFirst.mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
      where["versionCible"] === "2.8" ? null : ligne(),
    );
    await accepter(OBLIGATOIRES);
    expect(preuveEcrite().texteRempli).toContain("en version 2.8**, conclu le");
  });
});

describe("avenant n° 2 : le contrat 2.11 rempli est figé au clic", () => {
  it("la preuve porte le contrat rempli (texte et empreinte) à côté de l'empreinte du modèle", async () => {
    await accepter(OBLIGATOIRES);
    const p = preuveEcrite();
    expect(p.contratRempli).toBeTruthy();
    expect(p.contratRempli).not.toContain("{{");
    expect(p.contratRempli).toContain("Camille");
    expect(p.contratRempliSha256).toBe(
      createHash("sha256")
        .update(p.contratRempli ?? "")
        .digest("hex"),
    );
    expect(p.texteContratSha256).toBe(TEXTE_CONTRAT_2_11_SHA256);
    expect(p.contratRempliSha256).not.toBe(TEXTE_CONTRAT_2_11_SHA256);
    // posé tout de suite, avec ce texte
    expect(h.poserContrat).toHaveBeenCalledWith(
      A,
      TEXTE_CONTRAT_2_11_SHA256,
      "2.11",
      expect.objectContaining({ texte: p.contratRempli, sha256: p.contratRempliSha256 }),
    );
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
    empreinteLue: TEXTE_AVENANT_2_11_SHA256,
    maintenant: MAINTENANT,
  });

describe("entreprise fermée au registre public", () => {
  it("fermée : « accepte » refusé avec le libellé, aucune écriture", async () => {
    h.bloquee.mockResolvedValue(true);
    const r = await accepter(OBLIGATOIRES);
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
    const r = await accepter(OBLIGATOIRES);
    expect(r).toMatchObject({
      ok: false,
      raison: "panne",
      message: LIBELLE_REFUS_AVENANT.entreprise_inactive,
    });
    expect(h.changerStatut).not.toHaveBeenCalled();
  });
  it("fermée : « decline » passe toujours", async () => {
    h.bloquee.mockResolvedValue(true);
    h.changerStatut.mockResolvedValue(ligne({ statut: "decline" }));
    expect(await refuserSansCase()).toEqual({ ok: true, statut: "decline" });
    expect(h.bloquee).not.toHaveBeenCalled();
  });
});
