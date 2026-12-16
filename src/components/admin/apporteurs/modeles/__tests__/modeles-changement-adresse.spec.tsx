// Lot 4 : la section « Changement d'adresse e-mail » des modèles, en LECTURE SEULE.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ModelesChangementAdresse } from "../ModelesChangementAdresse";

const apercu = (gabarit: string, libelle: string, variante: string | null = null) => ({
  gabarit: gabarit as never,
  libelle,
  variante,
  sujet: "Objet exemple",
  apercu: { html: "<p>Corps exemple</p>", texte: "Corps exemple", objet: "Objet exemple" },
});

describe("ModelesChangementAdresse", () => {
  const html = renderToStaticMarkup(
    <ModelesChangementAdresse
      apercus={[
        apercu("apporteur-email-a-confirmer", "Confirmer sa nouvelle adresse"),
        apercu("apporteur-email-change", "Adresse changée", "Envoyé à la nouvelle adresse"),
        { ...apercu("apporteur-email-demande-bloquee", "Annulé"), apercu: null, sujet: null },
      ]}
    />,
  );

  it("chaque e-mail est annoncé « Non modifiable », avec son titre et sa version", () => {
    expect((html.match(/Non modifiable/g) ?? []).length).toBe(3);
    expect(html).toContain("Confirmer sa nouvelle adresse");
    expect(html).toContain("Adresse changée — Envoyé à la nouvelle adresse");
  });

  it("aucun champ, aucun bouton : on ne peut rien enregistrer", () => {
    expect(html).not.toMatch(/<textarea|<input\b(?![^>]*type="radio")|<form/);
    expect(html).not.toMatch(/Enregistrer|Revenir au modèle/);
  });

  it("un aperçu impossible est dit, sans casser la page", () => {
    expect(html).toContain("n&#x27;a pas pu être préparé");
  });
});
