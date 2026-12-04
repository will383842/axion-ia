/**
 * « Rattaché à » : ce qu'une ligne du journal dit de son rattachement, et où
 * elle s'ouvre. Jamais un UUID nu, jamais un lien fabriqué de travers.
 */

import { describe, expect, it } from "vitest";

import { rattachement } from "../libelle-rattachement";

const BASE = "/fr/console";
const ID = "8a1c2f3e-1111-4222-8333-444455556666";

describe("rattachement", () => {
  it("nomme et lie le dossier apporteur", () => {
    expect(rattachement("ApporteurReseau", ID, BASE)).toEqual({
      libelle: "Dossier apporteur",
      lien: `${BASE}/apporteurs/${ID}`,
    });
  });

  it("nomme et lie la fiche contact / candidat", () => {
    expect(rattachement("Submission", ID, BASE)).toEqual({
      libelle: "Fiche contact / candidat",
      lien: `${BASE}/contacts/messages/${ID}`,
    });
  });

  it("nomme et lie la candidature à une offre (l'écran qui la lit est celui-là)", () => {
    expect(rattachement("JobApplication", ID, BASE)).toEqual({
      libelle: "Candidature à une offre",
      lien: `${BASE}/contacts/candidatures/${ID}`,
    });
  });

  it("nomme l'entreprise présentée et renvoie à la liste des entreprises présentées", () => {
    expect(rattachement("PresentationEntreprise", ID, BASE)).toEqual({
      libelle: "Entreprise présentée",
      lien: `${BASE}/apporteurs/entreprises`,
    });
  });

  it("nomme et lie le rendez-vous", () => {
    expect(rattachement("Rencontre", ID, BASE)).toEqual({
      libelle: "Rendez-vous",
      lien: `${BASE}/rendez-vous/rencontres/${ID}`,
    });
  });

  it("sans entité : un tiret, aucun lien", () => {
    expect(rattachement(null, ID, BASE)).toEqual({ libelle: "—", lien: null });
    expect(rattachement(undefined, null, BASE)).toEqual({ libelle: "—", lien: null });
  });

  it("famille non couverte : le type brut, sans lien (jamais un faux)", () => {
    expect(rattachement("Enrollment", ID, BASE)).toEqual({ libelle: "Enrollment", lien: null });
    expect(rattachement("AlerteSysteme", ID, BASE)).toEqual({
      libelle: "AlerteSysteme",
      lien: null,
    });
  });

  it("identifiant qui n'est pas un UUID : le libellé reste, le lien tombe", () => {
    for (const entite of ["ApporteurReseau", "Submission", "PresentationEntreprise", "Rencontre"])
      expect(rattachement(entite, "pas-un-uuid", BASE).lien).toBeNull();
    expect(rattachement("ApporteurReseau", null, BASE)).toEqual({
      libelle: "Dossier apporteur",
      lien: null,
    });
  });

  it("le lien suit le préfixe admin reçu, sans chemin figé", () => {
    expect(rattachement("Submission", ID, "/en/admin").lien).toBe(
      `/en/admin/contacts/messages/${ID}`,
    );
  });
});
