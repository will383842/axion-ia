// @vitest-environment jsdom
// Correctif E2 point 4 : l'erreur « fin avant début » est reliée au champ (aria-invalid, aria-describedby).
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ChampPeriode, type TextesPeriode } from "./ChampPeriode";

const T: TextesPeriode = {
  debut: "Début",
  fin: "Fin",
  mois: "Mois",
  annee: "Année",
  sansMois: "—",
  sansAnnee: "—",
  enCours: "En cours",
  exemple: "ex.",
  votrePeriode: "Votre période :",
  secours: "Période",
  secoursAide: "aide",
  finAvantDebut: "La fin ne peut pas précéder le début.",
};

afterEach(cleanup);

describe("ChampPeriode : erreur reliée au champ", () => {
  it("sans erreur : ni aria-invalid ni message", () => {
    render(
      <ChampPeriode nom="q" id="p" valeur="2010 – 2012" anneeCourante={2026} max={30} textes={T} />,
    );
    expect(document.getElementById("p-fin-annee")!.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("fin avant début : le champ « année de fin » est invalide et décrit par le message", () => {
    render(
      <ChampPeriode nom="q" id="p" valeur="2010 – 2012" anneeCourante={2026} max={30} textes={T} />,
    );
    fireEvent.change(document.getElementById("p-fin-annee")!, { target: { value: "2005" } });
    const champ = document.getElementById("p-fin-annee")!;
    const alerte = screen.getByRole("alert");
    expect(champ.getAttribute("aria-invalid")).toBe("true");
    expect(champ.getAttribute("aria-describedby")).toBe(alerte.id);
    expect(alerte.textContent).toBe(T.finAvantDebut);
    // E3 B : cet identifiant ne doit jamais être celui du message d'erreur du serveur du formulaire.
    expect(alerte.id).toBe("p-fin-erreur");
  });
  it("erreur du serveur : la liste « année » du début est reliée au message du formulaire", () => {
    render(
      <ChampPeriode
        nom="q"
        id="p"
        valeur="2010 – 2012"
        anneeCourante={2026}
        max={30}
        textes={T}
        idErreurServeur="p-erreur"
      />,
    );
    const debut = document.getElementById("p")!;
    expect(debut.getAttribute("aria-describedby")).toBe("p-erreur");
    expect(debut.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById("p-fin-annee")!.getAttribute("aria-describedby")).toBeNull();
  });
});
