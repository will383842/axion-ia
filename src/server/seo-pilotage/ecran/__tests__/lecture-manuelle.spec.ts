import { describe, expect, it } from "vitest";

import {
  CLES_LIGNES,
  DELAI_NON_LU_JOURS,
  QUESTIONS_COPILOT,
  etatLectureMensuelle,
  libelleEtat,
  validerDepotFiche,
  type FicheMensuelle,
} from "../lecture-manuelle";

const AUJOURDHUI = "2026-12-04";

function ficheComplete(lueLe: string, surcharge: Record<string, unknown> = {}): unknown {
  const lignes: Record<string, unknown> = {};
  for (const cle of CLES_LIGNES) lignes[cle] = { statut: "rien_a_signaler" };
  return {
    lueLe,
    lignes: { ...lignes, ...surcharge },
    copilot: QUESTIONS_COPILOT.map((q) => ({ question: q, reponse: "ok" })),
  };
}

function fiche(lueLe: string, surcharge: Record<string, unknown> = {}): FicheMensuelle {
  const r = validerDepotFiche(ficheComplete(lueLe, surcharge));
  if (!r.ok) throw new Error(r.erreurs.join(";"));
  return r.fiche;
}

describe("contenu fixe de la fiche", () => {
  it("17 lignes fixes (dont Bing AI, Site Scan, motifs d'exclusion, signaux web, HTTPS, améliorations) et 10 questions Copilot", () => {
    expect([...CLES_LIGNES]).toEqual([
      "actions_manuelles",
      "securite",
      "suppressions",
      "videos",
      "exploration",
      "liens_csv",
      "utilisateurs",
      "bing_ai_performance",
      "bing_site_scan",
      "associations",
      "emails_google",
      "pages_motifs",
      "signaux_web",
      "https",
      "ameliorations",
      "valider_correction",
      "parametres_exploration",
    ]);
    expect(QUESTIONS_COPILOT).toHaveLength(10);
  });
  it("une fiche ancienne (14 lignes) lit les deux nouvelles lignes « non lu », jamais « rien à signaler »", () => {
    const lignes: Record<string, unknown> = {};
    for (const cle of CLES_LIGNES.slice(0, 14)) lignes[cle] = { statut: "rien_a_signaler" };
    const copilot = QUESTIONS_COPILOT.map((question) => ({ question, reponse: "réponse fictive" }));
    const r = validerDepotFiche({ lueLe: "2026-12-01", lignes, copilot }, { relecture: true });
    if (!r.ok) throw new Error(r.erreurs.join(" ; "));
    expect(r.fiche.lignes["valider_correction"]).toEqual({ statut: "non_lue" });
    expect(r.fiche.lignes["parametres_exploration"]).toEqual({ statut: "non_lue" });
    const etat = etatLectureMensuelle(r.fiche, "2026-12-02");
    expect(etat.lignes.find((l) => l.cle === "valider_correction")?.etat).toBe("non_lu");
    expect(etat.lignes.find((l) => l.cle === "parametres_exploration")?.etat).toBe("non_lu");
    expect(etat.global).toBe("non_lu");
  });
  it("le DÉPÔT d'une fiche à 14 lignes est refusé (les deux nouvelles lignes sont exigées)", () => {
    const lignes: Record<string, unknown> = {};
    for (const cle of CLES_LIGNES.slice(0, 14)) lignes[cle] = { statut: "rien_a_signaler" };
    const copilot = QUESTIONS_COPILOT.map((question) => ({ question, reponse: "réponse fictive" }));
    const r = validerDepotFiche({ lueLe: "2026-12-01", lignes, copilot });
    expect(r.ok).toBe(false);
  });
});

describe("nouvelles lignes du lot 29", () => {
  it("une fiche sans les nouvelles lignes est refusée", () => {
    const brut = ficheComplete("2026-12-01") as { lignes: Record<string, unknown> };
    for (const c of ["bing_ai_performance", "associations", "emails_google"]) delete brut.lignes[c];
    const r = validerDepotFiche(brut);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreurs.length).toBe(3);
  });
  it("une ligne marquée non lue, ou une fiche de 35 jours, rend « non lu »", () => {
    const e = etatLectureMensuelle(
      fiche("2026-12-01", { bing_ai_performance: { statut: "non_lue" } }),
      AUJOURDHUI,
    );
    expect(e.lignes.find((l) => l.cle === "bing_ai_performance")?.etat).toBe("non_lu");
    expect(
      etatLectureMensuelle(fiche("2026-10-30"), AUJOURDHUI).lignes.every(
        (l) => l.etat === "non_lu",
      ),
    ).toBe(true);
  });
});

describe("etatLectureMensuelle", () => {
  it("aucune fiche : tout « non lu », jamais « aucun problème »", () => {
    const e = etatLectureMensuelle(null, AUJOURDHUI);
    expect(e.global).toBe("non_lu");
    for (const l of e.lignes) expect(l.etat).toBe("non_lu");
    expect(JSON.stringify(e).toLowerCase()).not.toContain("aucun problème");
  });
  it("fiche vieille de 35 jours : « non lu »", () => {
    const e = etatLectureMensuelle(fiche("2026-10-30"), AUJOURDHUI);
    expect(DELAI_NON_LU_JOURS).toBe(35);
    expect(e.global).toBe("non_lu");
    expect(e.lignes.every((l) => l.etat === "non_lu")).toBe(true);
  });
  it("fiche de 34 jours : encore lue", () => {
    const e = etatLectureMensuelle(fiche("2026-10-31"), AUJOURDHUI);
    expect(e.global).toBe("rien_a_signaler");
  });
  it("fiche datée du futur : non lu (date incohérente)", () => {
    expect(etatLectureMensuelle(fiche("2026-12-10"), AUJOURDHUI).global).toBe("non_lu");
  });
  it("une ligne à signaler rend l'alerte globale", () => {
    const e = etatLectureMensuelle(
      fiche("2026-12-01", { actions_manuelles: { statut: "a_signaler", note: "Action reçue" } }),
      AUJOURDHUI,
    );
    expect(e.global).toBe("alerte");
    expect(e.lignes.find((l) => l.cle === "actions_manuelles")?.etat).toBe("alerte");
  });
  it("une ligne non lue ce mois-ci reste « non lu », même si les autres vont bien", () => {
    const e = etatLectureMensuelle(
      fiche("2026-12-01", { videos: { statut: "non_lue" } }),
      AUJOURDHUI,
    );
    expect(e.lignes.find((l) => l.cle === "videos")?.etat).toBe("non_lu");
    expect(e.global).toBe("non_lu");
  });
  it("alerte l'emporte sur non lu", () => {
    const e = etatLectureMensuelle(
      fiche("2026-12-01", {
        videos: { statut: "non_lue" },
        securite: { statut: "a_signaler", note: "x" },
      }),
      AUJOURDHUI,
    );
    expect(e.global).toBe("alerte");
  });
});

describe("validerDepotFiche", () => {
  it("accepte une fiche complète", () => {
    expect(validerDepotFiche(ficheComplete("2026-12-01")).ok).toBe(true);
  });
  it("refuse une ligne manquante : jamais d'« aucun problème » par omission", () => {
    const brut = ficheComplete("2026-12-01") as { lignes: Record<string, unknown> };
    delete brut.lignes["securite"];
    const r = validerDepotFiche(brut);
    expect(r.ok).toBe(false);
  });
  it("refuse « à signaler » sans note", () => {
    expect(
      validerDepotFiche(ficheComplete("2026-12-01", { securite: { statut: "a_signaler" } })).ok,
    ).toBe(false);
  });
  it("refuse une date invalide, un statut inconnu, un non-objet", () => {
    expect(validerDepotFiche(ficheComplete("01/12/2026")).ok).toBe(false);
    expect(
      validerDepotFiche(ficheComplete("2026-12-01", { videos: { statut: "tout_va_bien" } })).ok,
    ).toBe(false);
    expect(validerDepotFiche(null).ok).toBe(false);
    expect(validerDepotFiche("x").ok).toBe(false);
  });
  it("refuse un dépôt sans les 10 questions Copilot", () => {
    const brut = ficheComplete("2026-12-01") as { copilot: unknown[] };
    brut.copilot = brut.copilot.slice(0, 9);
    expect(validerDepotFiche(brut).ok).toBe(false);
  });
  it("accepte le mot « Grenoble » (décision du 05/12 : siège à Grenoble, jamais seul lieu d'activité)", () => {
    const r = validerDepotFiche(
      ficheComplete("2026-12-01", { securite: { statut: "a_signaler", note: "page Grenoble" } }),
    );
    expect(r.ok).toBe(true);
  });
  it("refuse un dépôt sans les 4 lignes du lot V2-5", () => {
    const brut = ficheComplete("2026-12-01") as { lignes: Record<string, unknown> };
    for (const c of ["pages_motifs", "signaux_web", "https", "ameliorations"])
      delete brut.lignes[c];
    const r = validerDepotFiche(brut);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreurs.length).toBe(4);
  });
  it("une ancienne fiche (10 lignes) rend les 4 nouvelles « non lu », jamais « rien à signaler »", () => {
    const f = fiche("2026-12-01") as { lignes: Record<string, unknown> };
    for (const c of ["pages_motifs", "signaux_web", "https", "ameliorations"]) delete f.lignes[c];
    const e = etatLectureMensuelle(f as never, AUJOURDHUI);
    expect(e.global).toBe("non_lu");
    expect(e.lignes.filter((l) => l.etat === "non_lu").map((l) => l.cle)).toEqual([
      "pages_motifs",
      "signaux_web",
      "https",
      "ameliorations",
    ]);
  });
});

describe("textes produits", () => {
  it("libellés, questions, états : rien d'autre que du français lisible", () => {
    const e = etatLectureMensuelle(null, AUJOURDHUI);
    const tout = JSON.stringify([e, QUESTIONS_COPILOT, libelleEtat("alerte")]);
    expect(tout).not.toMatch(/GSC|HCU|GEO/);
  });
});

describe("rappel mensuel (P-gsc-11)", () => {
  it("fiche périmée : le dernier passage reste affiché, avec l'alerte", () => {
    const e = etatLectureMensuelle(fiche("2026-10-30"), AUJOURDHUI);
    expect(e.lueLe).toBeNull();
    expect(e.dernierPassage).toEqual({ le: "2026-10-30", ageJours: 35 });
    expect(e.aRefaire).toBe(true);
  });
  it("fiche récente : pas de rappel", () => {
    const e = etatLectureMensuelle(fiche("2026-10-31"), AUJOURDHUI);
    expect(e.dernierPassage).toEqual({ le: "2026-10-31", ageJours: 34 });
    expect(e.aRefaire).toBe(false);
  });
  it("aucune fiche, ou fiche datée du futur : rappel, sans dernier passage inventé", () => {
    for (const f of [null, fiche("2026-12-10")]) {
      const e = etatLectureMensuelle(f, AUJOURDHUI);
      expect(e.dernierPassage).toBeNull();
      expect(e.aRefaire).toBe(true);
    }
  });
});
