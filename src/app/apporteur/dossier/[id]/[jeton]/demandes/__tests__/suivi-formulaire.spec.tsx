// @vitest-environment node
// Recette de la PR 3825 : D1 (SIRET seul sans coordonnées), D2 (refus affichés), D3 (note sans espace).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../actions-suivi", () => ({ formulaireSuivi: async () => {} }));

import { LIBELLE_REFUS_SUIVI } from "@/features/apporteurs-reseau/suivi-demande-page";

import { SuiviDemande } from "../SuiviDemande";
import type { DemandeEspace } from "../types";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const base = {
  id: "11111111-1111-4111-8111-111111111111",
  creeAt: new Date("2026-12-07T09:05:00Z"),
  avecCoordonnees: true,
  entreprise: null,
  contactNom: null,
  telephone: null,
  email: null,
  ville: null,
  message: null,
  rappelSouhaite: false,
  emailNonRemis: false,
} as unknown as DemandeEspace;

const suivi = (sur: Record<string, unknown> = {}): Record<string, unknown> => ({
  affectation: "provisoire",
  siret: null,
  recueAt: new Date("2026-12-07T09:05:00Z"),
  finPriorite: new Date("2026-12-07T13:05:00Z"),
  gestes: [],
  ...sur,
});
const rendre = (d: Record<string, unknown>) =>
  renderToStaticMarkup(
    <SuiviDemande d={{ ...base, ...d } as DemandeEspace} id={ID} jeton="jeton-de-test" />,
  ).replace(/&#x27;/g, "'");

describe("D1 : demande sans SIRET affectée", () => {
  const html = rendre({ avecCoordonnees: false, suivi: suivi() });
  it("affiche un formulaire réduit au seul champ SIRET", () => {
    expect(html).toContain("<form");
    expect(html).toContain('name="siret"');
    expect(html).toContain('name="siretSeul"');
  });
  it("sans geste, sans note, sans choix, sans rappel, sans coordonnées", () => {
    for (const nom of ["geste", "note", "choix", "rappelPrevu"])
      expect(html).not.toContain(`name="${nom}"`);
    expect(html).not.toContain("tel:");
  });
  it("SIRET déjà indiqué : plus de formulaire, accusé de réception", () => {
    const h2 = rendre({
      avecCoordonnees: false,
      suivi: suivi({ siret: "73282932000074" }),
    });
    expect(h2).not.toContain("<form");
    expect(h2).toContain("est reçu");
  });
  it("réservation perdue : pas de formulaire", () => {
    const h3 = rendre({
      avecCoordonnees: false,
      suivi: suivi({ affectation: "perdue" }),
    });
    expect(h3).not.toContain("<form");
  });
});

describe("D2 : un refus du formulaire est dit", () => {
  it("avec coordonnées : la phrase du refus est rendue près du bouton", () => {
    const html = rendre({
      suivi: suivi(),
      refusSuivi: "rappel_manquant",
    });
    expect(html).toContain('role="alert"');
    expect(html).toContain(LIBELLE_REFUS_SUIVI.rappel_manquant);
  });
  it("sans coordonnées : refus du SIRET rendu", () => {
    const html = rendre({
      avecCoordonnees: false,
      suivi: suivi(),
      refusSuivi: "siret_invalide",
    });
    expect(html).toContain(LIBELLE_REFUS_SUIVI.siret_invalide);
  });
  it("code inconnu : rien n'est rendu (liste fermée)", () => {
    const html = rendre({ suivi: suivi(), refusSuivi: "<script>" });
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain("&lt;script");
  });
});

describe("D3 : une note sans espace ne déborde pas", () => {
  it("l'élément du geste porte break-words", () => {
    const html = rendre({
      suivi: suivi({
        gestes: [
          {
            id: "g1",
            geste: "pas_joint",
            gesteAt: new Date("2026-12-07T10:00:00Z"),
            choix: null,
            note: "x".repeat(280),
            rappelPrevuAt: null,
          },
        ],
      }),
    });
    expect(html).toMatch(/<li[^>]*class="[^"]*break-words/);
  });
});

describe("relecture de la PR 3825", () => {
  it("parcours 1 : le texte ne promet aucun envoi à la personne", () => {
    const html = rendre({ suivi: suivi() });
    expect(html).not.toMatch(/vous écrit|vous écrira|vous envoie|vous recevrez un/i);
    expect(html).toContain("Vous ne recevez pas de message");
  });

  it("parcours 4 : le refus neutre a sa phrase", () => {
    const html = rendre({ suivi: suivi(), refusSuivi: "indisponible" });
    expect(html).toContain("Réessayez plus tard");
  });

  it("parcours 5 : après un refus, la note, le geste et le choix sont repris", () => {
    const html = rendre({
      suivi: suivi(),
      refusSuivi: "rappel_manquant",
      saisieSuivi: { geste: "prevu", choix: "a_rappeler", note: "Voir avec la gérante" },
    });
    expect(html).toMatch(/<textarea[^>]*>Voir avec la gérante<\/textarea>/);
    expect(html).toMatch(/checked="" value="prevu"/);
    expect(html).toMatch(/<option value="a_rappeler" selected/);
  });
});
