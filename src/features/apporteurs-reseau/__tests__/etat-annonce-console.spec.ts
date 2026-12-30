import { describe, expect, it } from "vitest";

import { libelleEtatAnnonce } from "../etat-annonce-console";

const base = { debutLe: "2027-01-01", annonceDecideeAt: new Date("2026-12-10T09:00:00.000Z") };

describe("libelleEtatAnnonce : ligne d'état en lecture seule", () => {
  it("décision vide : « Aucune annonce »", () => {
    expect(libelleEtatAnnonce({ ...base, annonceDecision: null, annonceDecideeAt: null }, 0)).toBe(
      "Aucune annonce.",
    );
  });
  it("a_envoyer : le jour prévu (le plus tardif de la publication et du 20 du mois précédent)", () => {
    expect(libelleEtatAnnonce({ ...base, annonceDecision: "a_envoyer" }, 0)).toBe(
      "Annonce prévue le 20/12/2026.",
    );
    expect(
      libelleEtatAnnonce(
        {
          ...base,
          annonceDecision: "a_envoyer",
          annonceDecideeAt: new Date("2026-12-24T09:00:00Z"),
        },
        0,
      ),
      // Décidée le 24 après le passage du matin : elle part le 25.
    ).toBe("Annonce prévue le 25/12/2026.");
  });
  it("envoyee : la date de fin de vague et le nombre d'apporteurs", () => {
    const t = new Date("2026-12-20T07:30:00.000Z");
    expect(
      libelleEtatAnnonce({ ...base, annonceDecision: "envoyee", annonceTermineeAt: t }, 12),
    ).toBe("Annonce envoyée le 20/12/2026 à 12 apporteurs.");
    expect(
      libelleEtatAnnonce({ ...base, annonceDecision: "envoyee", annonceTermineeAt: t }, 1),
    ).toBe("Annonce envoyée le 20/12/2026 à 1 apporteur.");
  });
  it("expiree et annulee", () => {
    expect(libelleEtatAnnonce({ ...base, annonceDecision: "expiree" }, 0)).toBe(
      "Annonce expirée : rien n'est parti.",
    );
    expect(libelleEtatAnnonce({ ...base, annonceDecision: "annulee" }, 0)).toBe("Annonce annulée.");
  });
  it("valeur inconnue : « Aucune annonce » (jamais un faux envoi)", () => {
    expect(libelleEtatAnnonce({ ...base, annonceDecision: "autre" }, 3)).toBe("Aucune annonce.");
  });
});
