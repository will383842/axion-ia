/** [E9a] Avenant « Demandes reçues par votre page » : texte, éligibilité, proposition, acceptation, isolation. */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  prisma: {
    apporteurReseau: { findUnique: vi.fn() },
    teamPageAvenant: {
      create: vi.fn(),
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    },
  },
  interrupteur: vi.fn(),
  resiliation: vi.fn(),
  retrait: vi.fn(),
  avenantEnregistre: vi.fn(),
  rdvActif: vi.fn(),
  dossier: vi.fn(),
  dossierParLien: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => {
  const prisma = m.prisma as Record<string, unknown>;
  prisma["$queryRaw"] = async () => [];
  prisma["$transaction"] = async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma);
  return { prisma };
});
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fenetreDeclarationPage: "equipe.fenetre_declaration_page" },
  interrupteurEquipeActif: m.interrupteur,
}));
vi.mock("../../resiliation", () => ({ lireResiliationEnCours: m.resiliation }));
vi.mock("../../retrait", () => ({ retraitDe: m.retrait }));
vi.mock("../../avenant/depot", () => ({ lireAvenantEnregistre: m.avenantEnregistre }));
vi.mock("../../interrupteur-rendez-vous", () => ({ validationParRendezVousActive: m.rdvActif }));
vi.mock("../../donnees", () => ({
  lireDossier: m.dossier,
  lireDossierParLien: m.dossierParLien,
}));

import { createHash } from "node:crypto";
import {
  TEXTE_AVENANT_PAGE_V1,
  VERSION_AVENANT_PAGE,
  remplirAcceptationAvenantPage,
  remplirTexteAvenantPage,
  sha256Texte,
  texteLisibleAvenantPage,
  type PartiesAvenantPage,
} from "../texte";
import { avenantPageAccepte, lireAvenantPageActif } from "../depot";
import { avenantPageEligible } from "../eligibilite";
import { proposerAvenantPage, retirerPropositionAvenantPage } from "../proposition";
import { deciderAvenantPage } from "../acceptation";
import { CASE_AVENANT_PAGE, LIBELLE_REFUS_AVENANT_PAGE } from "../regles";

const PARTIES: PartiesAvenantPage = {
  societeIdentite: "société par actions simplifiée au capital de 1 000 €",
  apporteurPartie: "Camille Test",
  apporteurStatut: "Entrepreneur individuel",
  apporteurSiren: "123456782",
  versionSignee: "2.8",
  dateContresignature: "1 décembre 2026",
  contratSigneSha256: "a".repeat(64),
};
const MAINTENANT = new Date("2026-12-10T10:00:00Z");
const ID = "11111111-1111-4111-8111-111111111111";
const SIGNEE_28 = { version: "2.8" };

beforeEach(() => {
  vi.clearAllMocks();
  m.interrupteur.mockResolvedValue(true);
  m.resiliation.mockResolvedValue(null);
  m.retrait.mockResolvedValue(null);
  m.avenantEnregistre.mockResolvedValue(null);
  m.rdvActif.mockReturnValue(true);
});

describe("texte de l'avenant", () => {
  it("est le texte validé : aucune marque de projet, les phrases clés mot pour mot", () => {
    expect(TEXTE_AVENANT_PAGE_V1).not.toMatch(/PROJET|non valid[ée]/i);
    expect(TEXTE_AVENANT_PAGE_V1.startsWith("# Avenant — « Demandes reçues par votre page »")).toBe(
      true,
    );
    expect(TEXTE_AVENANT_PAGE_V1).toContain(
      "**libre de l'accepter ou de le refuser**. Le refuser n'a aucune conséquence : votre page reste en ligne et le Contrat ne change pas.",
    );
    expect(TEXTE_AVENANT_PAGE_V1).toContain("Pendant dix jours à compter de son envoi");
    expect(TEXTE_AVENANT_PAGE_V1).toContain(
      "Le rappel de l'entreprise par la Société ne vaut jamais rendez-vous pour vous.",
    );
    expect(TEXTE_AVENANT_PAGE_V1).toContain("### Article 6 — Consentement à l'image (proposé)");
  });

  it("remplit les parties et laisse la clôture pour l'acceptation", () => {
    const texte = remplirTexteAvenantPage(PARTIES);
    expect(texte).toContain("Camille Test");
    expect(texte).toContain("`" + "a".repeat(64) + "`");
    expect(texte).toContain("{{DATE_ACCEPTATION}}");
    expect(texte).toContain("{{TEXTE_SHA256}}");
    expect(texte).not.toMatch(/\{\{(?!DATE_ACCEPTATION|TEXTE_SHA256)/);
  });

  it("remplit tout à l'acceptation : aucun champ ne reste, l'empreinte est celle du texte rempli", () => {
    const propose = remplirTexteAvenantPage(PARTIES);
    const sha = sha256Texte(propose);
    const rempli = remplirAcceptationAvenantPage(propose, {
      dateAcceptation: "10 décembre 2026",
      texteSha256: sha,
    });
    expect(rempli).not.toContain("{{");
    expect(rempli).toContain("le 10 décembre 2026 (empreinte du présent texte : `" + sha + "`)");
    expect(sha256Texte(rempli)).toBe(createHash("sha256").update(rempli, "utf8").digest("hex"));
    expect(sha256Texte(rempli)).not.toBe(sha);
  });

  it("refuse un champ vide, un champ inconnu et une valeur qui réintroduit un champ", () => {
    expect(() => remplirTexteAvenantPage({ ...PARTIES, apporteurPartie: "" })).toThrow(/vide/);
    expect(() => remplirTexteAvenantPage(PARTIES, "Bonjour {{INCONNU}}")).toThrow(/inconnu/);
    expect(() =>
      remplirTexteAvenantPage({ ...PARTIES, apporteurPartie: "x {{TEXTE_SHA256}}" }),
    ).toThrow(/invalide/);
  });

  it("la lecture avant acceptation ne porte pas la ligne de clôture", () => {
    const lisible = texteLisibleAvenantPage(remplirTexteAvenantPage(PARTIES));
    expect(lisible).not.toContain("Fait en ligne");
    expect(lisible).toContain("### Article 6");
  });
});

describe("éligibilité", () => {
  const apporteur = (signature: unknown, statut = "signe") => ({
    id: ID,
    statut,
    signatureApporteur: signature,
  });

  it("contrat signé en 2.8, non résilié, non retiré : éligible", async () => {
    expect(await avenantPageEligible(apporteur(SIGNEE_28), MAINTENANT)).toBe(true);
  });
  it("contrat 2.6 : non éligible", async () => {
    expect(await avenantPageEligible(apporteur({ version: "2.6" }), MAINTENANT)).toBe(false);
  });
  it("contrat non signé : non éligible", async () => {
    expect(await avenantPageEligible(apporteur(SIGNEE_28, "a_verifier"), MAINTENANT)).toBe(false);
  });
  it("résiliation en cours (préavis) : plus de nouvelle proposition", async () => {
    m.resiliation.mockResolvedValue({ notifieeLe: "x", effetLe: "y", dernierJourLe: "z" });
    expect(await avenantPageEligible(apporteur(SIGNEE_28), MAINTENANT)).toBe(false);
  });
  it("retiré du réseau : non éligible", async () => {
    m.retrait.mockResolvedValue(new Date());
    expect(await avenantPageEligible(apporteur(SIGNEE_28), MAINTENANT)).toBe(false);
  });
  it("règle par rendez-vous éteinte : non éligible", async () => {
    m.rdvActif.mockReturnValue(false);
    expect(await avenantPageEligible(apporteur(SIGNEE_28), MAINTENANT)).toBe(false);
  });
});

describe("proposition", () => {
  const DOSSIER = {
    id: ID,
    prenom: "Camille",
    nom: "Test",
    statutJuridique: "ei",
    siren: "123456782",
    siret: null,
    adresse: "1 rue de l'Exemple, 69001 Lyon",
    denomination: null,
    signeParSocieteAt: new Date("2026-12-01T00:00:00Z"),
    contratSigneSha256: "b".repeat(64),
  };
  const ROW = {
    id: ID,
    statut: "signe",
    signatureApporteur: SIGNEE_28,
    signeParSocieteAt: DOSSIER.signeParSocieteAt,
  };

  beforeEach(() => {
    m.prisma.apporteurReseau.findUnique.mockResolvedValue(ROW);
    m.dossier.mockResolvedValue(DOSSIER);
    m.prisma.teamPageAvenant.create.mockResolvedValue({ id: "avenant-1" });
  });

  it("interrupteur éteint : « Fonction éteinte. » et rien n'est écrit", async () => {
    m.interrupteur.mockResolvedValue(false);
    expect(await proposerAvenantPage(ID, MAINTENANT)).toEqual({
      ok: false,
      message: "Fonction éteinte.",
    });
    expect(m.prisma.teamPageAvenant.create).not.toHaveBeenCalled();
  });

  it("apporteur non éligible (2.6) : refusé, rien n'est écrit", async () => {
    m.prisma.apporteurReseau.findUnique.mockResolvedValue({
      ...ROW,
      signatureApporteur: { version: "2.6" },
    });
    const r = await proposerAvenantPage(ID, MAINTENANT);
    expect(r.ok).toBe(false);
    expect(m.prisma.teamPageAvenant.create).not.toHaveBeenCalled();
  });

  it("écrit une ligne `propose` dont l'empreinte est le SHA-256 du texte, sans toucher `apporteur_avenants`", async () => {
    const r = await proposerAvenantPage(ID, MAINTENANT);
    expect(r.ok).toBe(true);
    const data = m.prisma.teamPageAvenant.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      apporteurId: ID,
      version: VERSION_AVENANT_PAGE,
      statut: "propose",
    });
    expect(data.texteSha256).toBe(sha256Texte(data.texte));
    expect(data.texte).toContain("{{DATE_ACCEPTATION}}");
    expect(data.texte).toContain("`" + "b".repeat(64) + "`");
  });

  it("un seul avenant actif : l'index unique partiel refuse la seconde proposition", async () => {
    m.prisma.teamPageAvenant.create.mockRejectedValue(
      Object.assign(new Error("dup"), { code: "P2002" }),
    );
    expect(await proposerAvenantPage(ID, MAINTENANT)).toEqual({
      ok: false,
      message: "Un avenant est déjà actif pour cet apporteur.",
    });
  });

  it("retirer : seulement une proposition en attente ; un avenant accepté ne se retire jamais", async () => {
    m.prisma.teamPageAvenant.findFirst.mockResolvedValue({ id: "a", statut: "accepte" });
    expect((await retirerPropositionAvenantPage(ID)).ok).toBe(false);
    expect(m.prisma.teamPageAvenant.updateMany).not.toHaveBeenCalled();
    m.prisma.teamPageAvenant.findFirst.mockResolvedValue({ id: "a", statut: "propose" });
    m.prisma.teamPageAvenant.updateMany.mockResolvedValue({ count: 1 });
    expect((await retirerPropositionAvenantPage(ID)).ok).toBe(true);
  });
});

describe("acceptation", () => {
  const TEXTE = remplirTexteAvenantPage(PARTIES);
  const SHA = sha256Texte(TEXTE);
  const LIGNE = {
    id: "avenant-1",
    apporteurId: ID,
    version: VERSION_AVENANT_PAGE,
    texte: TEXTE,
    texteSha256: SHA,
    statut: "propose",
    proposeAt: MAINTENANT,
    accepteAt: null,
    declineAt: null,
    retireAt: null,
    preuve: null,
    pdfCle: null,
  };
  const base = {
    apporteurId: ID,
    jeton: "jeton",
    decision: "accepte" as const,
    cases: [CASE_AVENANT_PAGE.cle],
    ipHash: "h:abc",
    userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/120",
    empreinteLue: SHA,
    maintenant: MAINTENANT,
  };

  beforeEach(() => {
    m.dossierParLien.mockResolvedValue({ id: ID, statut: "signe", prenom: "Camille" });
    m.prisma.teamPageAvenant.findFirst.mockResolvedValue(LIGNE);
    m.prisma.teamPageAvenant.updateMany.mockResolvedValue({ count: 1 });
    m.prisma.apporteurReseau.findUnique.mockResolvedValue({
      id: ID,
      statut: "signe",
      signatureApporteur: SIGNEE_28,
    });
  });

  it("sans case cochée : refus, rien n'est écrit", async () => {
    const r = await deciderAvenantPage({ ...base, cases: [] });
    expect(r).toMatchObject({ ok: false, message: LIBELLE_REFUS_AVENANT_PAGE.case });
    expect(m.prisma.teamPageAvenant.updateMany).not.toHaveBeenCalled();
  });

  it("empreinte lue différente du texte stocké : refus", async () => {
    const r = await deciderAvenantPage({ ...base, empreinteLue: "0".repeat(64) });
    expect(r).toMatchObject({ ok: false, message: LIBELLE_REFUS_AVENANT_PAGE.texte_modifie });
    expect(m.prisma.teamPageAvenant.updateMany).not.toHaveBeenCalled();
  });

  it("contrat devenu non éligible (préavis) : refus", async () => {
    m.resiliation.mockResolvedValue({ notifieeLe: "x", effetLe: "y", dernierJourLe: "z" });
    const r = await deciderAvenantPage(base);
    expect(r).toMatchObject({ ok: false, message: LIBELLE_REFUS_AVENANT_PAGE.non_eligible });
  });

  it("accepte : preuve complète (IP hachée, navigateur résumé, case, texte rempli, empreintes)", async () => {
    const r = await deciderAvenantPage(base);
    expect(r).toEqual({ ok: true, statut: "accepte" });
    const appel = m.prisma.teamPageAvenant.updateMany.mock.calls[0]![0];
    expect(appel.where).toEqual({
      id: "avenant-1",
      statut: "propose",
      version: "demandes-page-v1",
    });
    expect(appel.data.statut).toBe("accepte");
    const preuve = appel.data.preuve;
    expect(preuve).toMatchObject({
      case: CASE_AVENANT_PAGE.cle,
      ipHash: "h:abc",
      texteSha256: SHA,
      accepteAt: MAINTENANT.toISOString(),
      version: VERSION_AVENANT_PAGE,
    });
    expect(preuve.texteRempli).not.toContain("{{");
    expect(preuve.texteRempli).toContain(SHA);
    expect(preuve.texteRempliSha256).toBe(sha256Texte(preuve.texteRempli));
    expect(preuve.navigateur).not.toContain("Mozilla/5.0 (X11");
  });

  it("refuser n'a aucune condition ni conséquence : ni case, ni empreinte, statut `decline`", async () => {
    const r = await deciderAvenantPage({
      ...base,
      decision: "decline",
      cases: [],
      empreinteLue: "",
    });
    expect(r).toEqual({ ok: true, statut: "decline" });
    expect(m.prisma.teamPageAvenant.updateMany.mock.calls[0]![0].data.statut).toBe("decline");
  });

  it("double clic : déjà accepté = idempotent, rien n'est réécrit", async () => {
    m.prisma.teamPageAvenant.findFirst.mockResolvedValue({ ...LIGNE, statut: "accepte" });
    expect(await deciderAvenantPage(base)).toEqual({ ok: true, statut: "accepte" });
    expect(m.prisma.teamPageAvenant.updateMany).not.toHaveBeenCalled();
  });

  it("un avenant accepté ne devient jamais refusé", async () => {
    m.prisma.teamPageAvenant.findFirst.mockResolvedValue({ ...LIGNE, statut: "accepte" });
    const r = await deciderAvenantPage({ ...base, decision: "decline" });
    expect(r).toMatchObject({ ok: false, message: LIBELLE_REFUS_AVENANT_PAGE.statut_final });
  });

  it("proposition retirée ou absente : rien à accepter", async () => {
    m.prisma.teamPageAvenant.findFirst.mockResolvedValue(null);
    expect(await deciderAvenantPage(base)).toMatchObject({
      ok: false,
      message: LIBELLE_REFUS_AVENANT_PAGE.rien_a_accepter,
    });
  });

  it("lien inconnu ou dossier retiré du réseau : neutre", async () => {
    m.dossierParLien.mockResolvedValue({ id: ID, statut: "signe", restreint: true });
    expect(await deciderAvenantPage(base)).toMatchObject({ ok: false, raison: "introuvable" });
  });
});

describe("isolation de `apporteur_avenants` et de la règle d'attribution", () => {
  const dossier = join(process.cwd(), "src/features/apporteurs-reseau/avenant-page");
  const sources = readdirSync(dossier)
    .filter((f) => f.endsWith(".ts"))
    .map((f) => [f, readFileSync(join(dossier, f), "utf8")] as const);

  it("aucune écriture dans `apporteur_avenants` depuis le dossier avenant-page", () => {
    for (const [f, t] of sources) {
      expect(t, f).not.toMatch(/apporteurAvenant\.(create|update|updateMany|delete|upsert)/);
    }
  });

  it("la règle d'attribution ne lit jamais `team_page_avenants` : `avenantEnregistreDe` et `lireAvenantsEnregistres`", () => {
    const racine = join(process.cwd(), "src/features/apporteurs-reseau");
    for (const f of ["presentations.ts", "avenant/depot.ts", "regle-attribution.ts"]) {
      expect(readFileSync(join(racine, f), "utf8"), f).not.toMatch(
        /teamPageAvenant|team_page_avenants/,
      );
    }
  });
});

describe("lectures de `team_page_avenants` : filtres de version et de fin", () => {
  it("n°12 : `avenantPageAccepte` ne lit QUE `demandes-page-v1` accepté (l'option d'appel n'active jamais l'ancienne règle)", async () => {
    m.prisma.teamPageAvenant.findFirst.mockResolvedValue({ id: "a" });
    const date = new Date("2026-12-10T10:00:00Z");
    await avenantPageAccepte(ID, date);
    const { where } = m.prisma.teamPageAvenant.findFirst.mock.calls.at(-1)![0];
    expect(where).toEqual({
      apporteurId: ID,
      version: VERSION_AVENANT_PAGE,
      statut: "accepte",
      accepteAt: { lte: date },
    });
  });

  it("n°2 : `lireAvenantPageActif` compte une ligne `retire` dont la fin est postérieure à l'instant", async () => {
    m.prisma.teamPageAvenant.findFirst.mockResolvedValue(null);
    const maintenant = new Date("2026-12-10T10:00:00Z");
    await lireAvenantPageActif(ID, maintenant);
    const { where } = m.prisma.teamPageAvenant.findFirst.mock.calls.at(-1)![0];
    expect(where).toEqual({
      apporteurId: ID,
      OR: [
        { statut: { in: ["propose", "accepte"] } },
        { statut: "retire", retireAt: { gt: maintenant } },
      ],
    });
  });
});
