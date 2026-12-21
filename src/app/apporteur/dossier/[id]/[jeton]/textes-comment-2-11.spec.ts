// Contrat 2.11 : l'encadré « Comment ça se passe » dit la validation à la RÉSERVATION du rendez-vous.
// Les signataires des versions précédentes gardent leur texte mot pour mot.
import { describe, expect, it } from "vitest";

import { comment, commentRendezVous, lignesComment } from "./textes-comment";

describe("textes 2.11", () => {
  it("la variante 2.11 parle de réservation, jamais de « a eu lieu »", () => {
    const t = lignesComment("reservation", 6, 60, true).join(" ");
    expect(t).toContain("réservé");
    expect(t).not.toMatch(/a eu lieu/);
    expect(t).toContain("6 mois");
    expect(t).toContain("60 jours");
    expect(t).toContain("trente jours au repos");
  });

  it("ne promet rien : ni délai de réponse, ni gain, ni vérification", () => {
    const t = lignesComment("reservation", 6, 60, true).join(" ");
    expect(t).not.toMatch(/Aucun gain garanti|vérifi|!|garanti/i);
  });

  it("sans le drapeau 2.11, les textes anciens sont inchangés", () => {
    expect(lignesComment(null, 6, 60)).toEqual(comment(6));
    expect(lignesComment("rendez_vous", 6, 60)).toEqual(commentRendezVous(60, 6));
    // « reservation » sans la 2.11 : le texte « rendez-vous », jamais celui de la 2.6.
    expect(lignesComment("reservation", 6, 60, false)).toEqual(commentRendezVous(60, 6));
    expect(lignesComment("reservation", 6, 60)).not.toEqual(comment(6));
    expect(commentRendezVous(60, 6)[2]).toBe(
      "Elle est validée à votre nom dès qu'un premier rendez-vous avec Axion-IA.com a eu lieu, s'il a été pris pendant ces 60 jours. Les 6 mois pendant lesquels elle vous est rattachée partent alors du jour de ce rendez-vous.",
    );
  });
});
