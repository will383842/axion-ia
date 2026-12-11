import { describe, expect, it } from "vitest";

import { chargeEmailApercu, etatCarte, recapitulatif } from "../challenge-apercu";
import { phrasesDeLEncart } from "../challenge-regles";

const vue = {
  id: "i",
  titre: "Prime fictive",
  produit: "journee-ia" as const,
  seuil: 10,
  primeHtCents: 200_000,
  debutLe: "2099-01-01",
  finLe: "2099-01-31",
  paiementJusquAu: "2099-03-31",
  affiche: null,
};

describe("aperçus d'un challenge", () => {
  it("l'e-mail cite la règle de l'encart mot pour mot, pour un apporteur fictif", () => {
    const c = chargeEmailApercu(vue);
    const p = phrasesDeLEncart(vue);
    expect(c.regle).toBe(p.principale);
    expect(c.rassurance).toBe(p.rassurance);
    expect(c.prenom).toBe("Camille");
    expect(String(c.lienEspace)).toContain("exemple.invalid");
  });
  it("brouillon avec date de paiement = en attente de validation", () => {
    expect(etatCarte("brouillon", { paiementJusquAu: "2099-03-31" })).toBe("en_attente");
    expect(etatCarte("brouillon", { paiementJusquAu: null })).toBe("brouillon");
    expect(etatCarte("en_cours", { paiementJusquAu: null })).toBe("en_cours");
  });
  it("récapitulatif : e-mail non envoyé / annonce unique / archivé", () => {
    const base = { nb: 7, annonceActive: true, annonceDecision: null };
    expect(recapitulatif({ ...base, statut: "publie" })).toBe(
      "Publié pour 7 apporteurs, e-mail d'annonce non envoyé.",
    );
    expect(recapitulatif({ ...base, statut: "brouillon" })).toContain("une seule fois");
    expect(recapitulatif({ ...base, statut: "brouillon", annonceActive: false })).toContain(
      "aucun e-mail",
    );
    expect(recapitulatif({ ...base, statut: "archive" })).toContain("Archivé");
  });
});
