// « Présenter un contact » (lot 5-F1) : états vide, normal et erreur du composant.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";

import { PresenterUnContact } from "./PresenterUnContact";

const LIEN = "https://exemple.invalid/fr/apporteur-affaires?presente-par=aaaaaaaaaa";

describe("PresenterUnContact", () => {
  const rendu = (p: Parameters<typeof PresenterUnContact>[0]) =>
    renderToStaticMarkup(<PresenterUnContact {...p} />);

  it("état vide : le lien et la phrase d'attente", () => {
    const html = rendu({ lien: LIEN, presentes: [] });
    expect(html).toContain("aaaaaaaaaa");
    expect(html).toContain("Aucun contact présenté pour le moment.");
    expect(html).toMatch(/compte seulement si elle n’a\s+encore ni candidature ni contrat/);
    expect(html).toContain("le premier lien enregistré qui compte");
    expect(formulesInterdites(html)).toEqual([]);
  });

  it("état normal : prénom, initiale, état, sans montant", () => {
    const html = rendu({
      lien: null,
      presentes: [
        {
          prenom: "Camille",
          initiale: "E.",
          etat: "en_signature",
        },
        { prenom: "Dominique", initiale: "M.", etat: "signe" },
      ],
    });
    expect(html).toContain("Camille E.");
    expect(html).toContain("En signature");
    expect(html).toContain("Signé");
    expect(html).not.toMatch(/présenté le|\d{4}|sans suite|refus/i);
    expect(html).toContain("Votre lien n’est pas disponible");
    expect(html).not.toContain("€");
  });

  it("état erreur : un lien pour réessayer", () => {
    expect(rendu({ erreur: true, hrefReessayer: "/x" })).toContain('role="alert"');
  });
});
