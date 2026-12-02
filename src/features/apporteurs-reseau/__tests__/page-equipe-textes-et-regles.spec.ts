/**
 * Lot 39, PR 1 — la page de l'apporteur dans l'équipe : textes et règles PURES (aucun écran, aucune base).
 * Décisions de Will (2026-12-02) : case d'accord OBLIGATOIRE, page = clause du contrat, prénom seul,
 * photo demandée avec les pièces, pas de LinkedIn, département par défaut, photo effacée à la fin.
 */
import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { texteConsentementParVersion } from "@/lib/equipe/donnees";

import {
  CLAUSE_PAGE_EQUIPE,
  CLAUSE_PAGE_EQUIPE_EN_VIGUEUR,
  clauseEnVigueurPourContrat,
  CONSENTEMENT_PAGE_EQUIPE,
  CRITERES_PHOTO,
  DELAI_EFFACEMENT_FICHE_JOURS,
  LINKEDIN_PROPOSE_AUX_APPORTEURS,
  PHOTO_OBLIGATOIRE_POUR_PUBLIER,
  TEXTE_DEMANDE_PHOTO,
  accordPageEquipeRecevable,
  localisationAffichee,
  momentRetraitPage,
  peutDemanderSaPage,
  prenomPourLaPage,
} from "../page-equipe-regles";

const VOCABULAIRE_INTERDIT =
  /OÜ|estoni|grenoble|aucun gain garanti|\d\s?€|\beuros?\b|tarif|linkedin/iu;

const tous = [
  CONSENTEMENT_PAGE_EQUIPE.texte,
  CLAUSE_PAGE_EQUIPE.texte,
  TEXTE_DEMANDE_PHOTO,
  ...CRITERES_PHOTO.map((c) => c.texte),
].join("\n");

describe("textes", () => {
  it("la demande de photo reprend la formule de Will", () => {
    expect(TEXTE_DEMANDE_PHOTO).toContain(
      "une belle photo où vous présentez bien : elle servira à votre page d'apporteur d'affaires sur notre site",
    );
  });
  it("le texte d'accord est une version propre, retrouvable par sa version", () => {
    expect(CONSENTEMENT_PAGE_EQUIPE.version).toBe("team-publication-apporteur-v1");
    expect(texteConsentementParVersion("publication", CONSENTEMENT_PAGE_EQUIPE.version)).toBe(
      CONSENTEMENT_PAGE_EQUIPE.texte,
    );
  });
  it("prénom seul, jamais le nom de famille ; retrait à la fin du contrat ; relecture", () => {
    expect(CONSENTEMENT_PAGE_EQUIPE.texte).toMatch(/prénom/i);
    expect(CONSENTEMENT_PAGE_EQUIPE.texte).toMatch(/jamais mon nom de famille/i);
    expect(CONSENTEMENT_PAGE_EQUIPE.texte).toMatch(/fin de mon contrat/i);
    expect(CLAUSE_PAGE_EQUIPE.texte).toMatch(/prénom/i);
    expect(CLAUSE_PAGE_EQUIPE.texte).toMatch(/fin du contrat/i);
    expect(CLAUSE_PAGE_EQUIPE.texte).toMatch(/photo/i);
  });
  it("l'accord n'est plus « facultatif » : il confirme la clause du contrat", () => {
    expect(tous).not.toMatch(/facultatif/i);
    expect(CONSENTEMENT_PAGE_EQUIPE.texte).toMatch(/clause/i);
  });
  it("vocabulaire interdit : ni OÜ/Estonie/Vienne, ni prix, ni LinkedIn", () => {
    expect(tous).not.toMatch(VOCABULAIRE_INTERDIT);
  });
  it("le motif rougit bien sur « Axion IA OÜ » (drapeau u) et sur les autres mots", () => {
    expect("Axion IA OÜ").toMatch(VOCABULAIRE_INTERDIT);
    for (const t of [
      "Estonie",
      "à Grenoble",
      "aucun gain garanti",
      "10 €",
      "5 euros",
      "tarif",
      "LinkedIn",
    ]) {
      expect(t).toMatch(VOCABULAIRE_INTERDIT);
    }
  });
  it("textes figés : un texte d'accord est une preuve qui ne change jamais (empreinte sha256)", () => {
    const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
    expect(sha(CONSENTEMENT_PAGE_EQUIPE.texte)).toBe(
      "7786ac61dceaf625bb9eab18f980b1457423a18e3b8264db97fa125d32bd16e8",
    );
    expect(sha(CLAUSE_PAGE_EQUIPE.texte)).toBe(
      "d8527a3b9e927b693872ba1c16523aec0937e28c8389d1b6c69664062d7dcf45",
    );
  });
  it("critères « présente bien » : liste fermée, identifiants uniques", () => {
    const ids = CRITERES_PHOTO.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(
      expect.arrayContaining(["visage_seul", "de_face", "nette", "fond_neutre", "recente"]),
    );
  });
});

describe("décisions figées", () => {
  it("pas de LinkedIn ; photo obligatoire pour publier ; fiche effacée après 30 jours", () => {
    expect(LINKEDIN_PROPOSE_AUX_APPORTEURS).toBe(false);
    expect(PHOTO_OBLIGATOIRE_POUR_PUBLIER).toBe(true);
    expect(DELAI_EFFACEMENT_FICHE_JOURS).toBe(30);
  });
});

describe("accordPageEquipeRecevable — case obligatoire", () => {
  it("refuse tout ce qui n'est pas exactement true", () => {
    expect(accordPageEquipeRecevable(true)).toBe(true);
    for (const v of [false, undefined, null, "true", "on", 1]) {
      expect(accordPageEquipeRecevable(v)).toBe(false);
    }
  });
});

describe("peutDemanderSaPage", () => {
  const base = {
    statut: "signe",
    versionContrat: "2.9",
    restreint: false,
    retireDuReseau: false,
  } as const;
  it("la clause n'est dans aucun contrat signé : le drapeau est baissé", () => {
    expect(CLAUSE_PAGE_EQUIPE_EN_VIGUEUR).toBe(false);
    expect(peutDemanderSaPage(base)).toBe(false);
  });
  it("clause en vigueur : seulement pour un contrat 2.9 ou plus récent", () => {
    expect(clauseEnVigueurPourContrat("2.8", true)).toBe(false);
    expect(clauseEnVigueurPourContrat("2.9", true)).toBe(true);
    expect(clauseEnVigueurPourContrat("2.10", true)).toBe(true);
    expect(clauseEnVigueurPourContrat("3.0", true)).toBe(true);
    expect(clauseEnVigueurPourContrat("n'importe quoi", true)).toBe(false);
    expect(clauseEnVigueurPourContrat("2.9", false)).toBe(false);
    expect(peutDemanderSaPage({ ...base, versionContrat: "2.8" }, true)).toBe(false);
  });
  it("oui : signé 2.9, pas restreint, pas retiré (clause en vigueur)", () => {
    expect(peutDemanderSaPage(base, true)).toBe(true);
  });
  it("non : dossier non signé, résilié, restreint ou retiré du réseau", () => {
    expect(peutDemanderSaPage({ ...base, statut: "dossier_en_cours" }, true)).toBe(false);
    expect(peutDemanderSaPage({ ...base, statut: "resilie" }, true)).toBe(false);
    expect(peutDemanderSaPage({ ...base, restreint: true }, true)).toBe(false);
    expect(peutDemanderSaPage({ ...base, retireDuReseau: true }, true)).toBe(false);
  });
  it("apporteur en préavis (statut encore signé) : peut demander sa page, retirée à la prise d'effet seulement", () => {
    const effet = new Date("2026-12-10T00:00:00Z");
    expect(peutDemanderSaPage({ ...base, statut: "signe" }, true)).toBe(true);
    const veille = new Date("2026-12-09T12:00:00Z");
    expect(
      momentRetraitPage({ cause: "resiliation", dateEffet: effet, maintenant: veille }).retirer,
    ).toBe(false);
    expect(
      momentRetraitPage({ cause: "resiliation", dateEffet: effet, maintenant: effet }).retirer,
    ).toBe(true);
  });
});

describe("prenomPourLaPage — prénom seul", () => {
  it("accepte le prénom", () => {
    expect(prenomPourLaPage("Julie", "Julie Martin")).toEqual({ ok: true, prenom: "Julie" });
  });
  it("refuse un prénom qui contient le nom de famille", () => {
    expect(prenomPourLaPage("Julie Martin", "Julie Martin")).toEqual({
      ok: false,
      motif: "contient-nom-de-famille",
    });
    expect(prenomPourLaPage("Martin", "Julie Martin").ok).toBe(false);
  });
  it("refuse le vide", () => {
    expect(prenomPourLaPage("  ", "Julie Martin")).toEqual({ ok: false, motif: "vide" });
  });
});

describe("localisationAffichee — département par défaut", () => {
  it("département seul tant que l'apporteur n'a pas choisi la ville", () => {
    expect(
      localisationAffichee({ departement: "Isère", ville: "Vienne", choisitLaVille: false }),
    ).toBe("Isère");
  });
  it("la ville seulement si choisie", () => {
    expect(
      localisationAffichee({ departement: "Isère", ville: "Voiron", choisitLaVille: true }),
    ).toBe("Voiron");
  });
  it("ville choisie mais vide : retombe sur le département", () => {
    expect(localisationAffichee({ departement: "Isère", ville: " ", choisitLaVille: true })).toBe(
      "Isère",
    );
  });
});

describe("momentRetraitPage", () => {
  const eff = new Date("2026-12-10T00:00:00Z");
  it("pas pendant le préavis", () => {
    expect(
      momentRetraitPage({
        cause: "resiliation",
        dateEffet: eff,
        maintenant: new Date("2026-12-09T23:59:00Z"),
      }).retirer,
    ).toBe(false);
  });
  it("le jour de la prise d'effet : page retirée, photo effacée, fiche effacée à J+30", () => {
    const m = momentRetraitPage({ cause: "resiliation", dateEffet: eff, maintenant: eff });
    expect(m).toMatchObject({ retirer: true, effacerPhoto: true });
    expect(m.effacerFicheApres?.toISOString()).toBe("2027-01-09T00:00:00.000Z");
  });
  it("retrait du réseau par l'administrateur : tout de suite", () => {
    const now = new Date("2026-12-02T10:00:00Z");
    const m = momentRetraitPage({ cause: "retrait_reseau", maintenant: now });
    expect(m).toMatchObject({ retirer: true, effacerPhoto: true });
    expect(m.effacerFicheApres?.toISOString()).toBe("2027-01-01T10:00:00.000Z");
  });
  it("à la demande de la personne : retrait immédiat, photo effacée tout de suite", () => {
    const now = new Date("2026-12-02T10:00:00Z");
    const m = momentRetraitPage({ cause: "personne", maintenant: now });
    expect(m).toMatchObject({ retirer: true, effacerPhoto: true });
    expect(m.effacerFicheApres?.toISOString()).toBe("2027-01-01T10:00:00.000Z");
  });
  it("résiliation sans date d'effet connue : ne retire rien", () => {
    expect(momentRetraitPage({ cause: "resiliation", maintenant: eff }).retirer).toBe(false);
  });
});
