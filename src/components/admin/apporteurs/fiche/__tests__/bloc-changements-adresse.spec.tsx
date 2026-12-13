// Lot 4 : le bloc « Changements d'adresse » de la fiche apporteur. Lecture seule, adresses MASQUÉES.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BlocChangementsAdresse } from "../BlocChangementsAdresse";

const base = { lignes: [], enAttente: null, panne: false } as const;

describe("BlocChangementsAdresse", () => {
  it("aucun changement : le dit, sans tableau", () => {
    const html = renderToStaticMarkup(<BlocChangementsAdresse donnees={base} />);
    expect(html).toContain("Changements d&#x27;adresse");
    expect(html).toContain("Aucun changement d&#x27;adresse e-mail.");
    expect(html).not.toContain("<li");
  });

  it("une ligne : date, adresses masquées, état et auteur ; aucun formulaire ni bouton", () => {
    const html = renderToStaticMarkup(
      <BlocChangementsAdresse
        donnees={{
          ...base,
          lignes: [
            {
              id: "1",
              demandeeAt: new Date("2026-12-18T09:00:00Z"),
              confirmeeAt: new Date("2026-12-18T09:30:00Z"),
              opposeeAt: null,
              aVerifier: false,
              origine: "console",
              nomAdmin: "Williams",
              ancienMasque: "a***@exemple.invalid",
              nouveauMasque: "n***@exemple.invalid",
              statut: "confirmee",
            },
          ],
        }}
      />,
    );
    expect(html).toContain("18 décembre 2026");
    expect(html).toContain("a***@exemple.invalid → n***@exemple.invalid");
    expect(html).toContain("Changée");
    expect(html).toContain("Console : Williams");
    expect(html).not.toMatch(/<form|<button|<input/);
  });

  it("retour en arrière : daté par l'opposition ; opposition « sans retour » : badge « à vérifier »", () => {
    const ligne = {
      id: "2",
      demandeeAt: new Date("2026-12-01T09:00:00Z"),
      confirmeeAt: new Date("2026-12-02T09:00:00Z"),
      opposeeAt: new Date("2026-12-08T09:00:00Z"),
      aVerifier: false,
      origine: "espace",
      nomAdmin: null,
      ancienMasque: "a***@exemple.invalid",
      nouveauMasque: "n***@exemple.invalid",
      statut: "annulee_retour",
    };
    const retour = renderToStaticMarkup(
      <BlocChangementsAdresse donnees={{ ...base, lignes: [ligne] }} />,
    );
    expect(retour).toContain("8 décembre 2026");
    expect(retour).toContain("Contesté le 8 décembre 2026");
    expect(retour).not.toContain("à vérifier");
    const marque = renderToStaticMarkup(
      <BlocChangementsAdresse
        donnees={{ ...base, lignes: [{ ...ligne, statut: "confirmee", aVerifier: true }] }}
      />,
    );
    expect(marque).toContain(
      "Contesté, accès coupé : à vérifier. Pour réactiver, saisir de nouveau l&#x27;adresse actuelle depuis la correction de coordonnées.",
    );
  });

  it("demande en attente : mention avec l'échéance, adresse masquée seulement", () => {
    const html = renderToStaticMarkup(
      <BlocChangementsAdresse
        donnees={{
          ...base,
          lignes: [],
          enAttente: {
            nouveauMasque: "n***@exemple.invalid",
            demandeeAt: new Date("2026-12-18T09:00:00Z"),
            echeance: new Date("2026-12-19T09:00:00Z"),
          },
        }}
      />,
    );
    expect(html).toContain("Demande en attente");
    expect(html).toContain("n***@exemple.invalid");
    expect(html).toContain("19 décembre 2026");
  });

  it("panne de lecture : message d'erreur, la fiche reste affichée", () => {
    const html = renderToStaticMarkup(
      <BlocChangementsAdresse donnees={{ ...base, panne: true }} />,
    );
    expect(html).toContain("n&#x27;a pas pu être lu");
    expect(html).not.toContain("Aucun changement");
  });
});
