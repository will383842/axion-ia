import { describe, expect, it } from "vitest";
import {
  CLES_LIGNES,
  CLES_LIGNES_EQUIPE4,
  QUESTIONS_COPILOT,
  clesActives,
  etatLectureMensuelle,
  validerDepotFiche,
} from "../lecture-manuelle";

const ALLUME = { SEO_FICHE_EQUIPE4_ENABLED: "true" };
const brut = (cles: ReadonlyArray<string>) => ({
  lueLe: "2030-01-01",
  lignes: Object.fromEntries(cles.map((c) => [c, { statut: "rien_a_signaler" }])),
  copilot: QUESTIONS_COPILOT.map((question) => ({ question, reponse: "fictif" })),
});

describe("lignes de l'extension équipe 4", () => {
  it("drapeau éteint : les lignes d'avant, rien de plus", () => {
    expect(clesActives({})).toEqual(CLES_LIGNES);
    expect(validerDepotFiche(brut(CLES_LIGNES), { cles: clesActives({}) }).ok).toBe(true);
  });
  it("drapeau allumé : 8 lignes de plus, exigées au dépôt", () => {
    expect(CLES_LIGNES_EQUIPE4).toEqual([
      "liens_externes",
      "fiche_google_tiers",
      "discover_ia_generative",
      "linkedin_post_inspector",
      "safesearch",
      "recommandations",
      "rapports_enrichis",
      "annotations_sc",
    ]);
    const cles = clesActives(ALLUME);
    expect(cles).toEqual([...CLES_LIGNES, ...CLES_LIGNES_EQUIPE4]);
    expect(validerDepotFiche(brut(CLES_LIGNES), { cles }).ok).toBe(false);
    expect(validerDepotFiche(brut(cles), { cles }).ok).toBe(true);
  });
  it("fiche déjà stockée : toujours lisible, nouvelles lignes « non lu »", () => {
    const cles = clesActives(ALLUME);
    const r = validerDepotFiche(brut(CLES_LIGNES), { relecture: true, cles });
    if (!r.ok) throw new Error(r.erreurs.join(" ; "));
    const e = etatLectureMensuelle(r.fiche, "2030-01-02", cles);
    expect(e.lignes.filter((l) => l.etat === "non_lu").map((l) => l.cle)).toEqual([
      ...CLES_LIGNES_EQUIPE4,
    ]);
  });
  it("fiche déposée drapeau allumé puis éteint : relue sans erreur", () => {
    const r = validerDepotFiche(brut(clesActives(ALLUME)), { relecture: true, cles: CLES_LIGNES });
    expect(r.ok).toBe(true);
  });
});
