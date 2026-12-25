// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { JourCalendrier } from "../../contrat";
import { bornesMois } from "../../contrat";
import { Mois, moisDemande, moisVoisin } from "../Mois";

afterEach(cleanup);
const P = "pfx-essai";

const JOURS: JourCalendrier[] = [
  {
    jour: "2026-12-10",
    elements: [{ cle: "a-1", titre: "Article en ligne", famille: "guide", etat: "publie" }],
  },
  {
    jour: "2026-12-22",
    elements: [
      { cle: "s-9", titre: "Sujet à venir", famille: "ville", etat: "prevu" },
      { cle: "j-4", titre: "Texte écrit", famille: "actualite", etat: "a_relire" },
    ],
  },
];

function rendre(mois = "2026-12", aujourdhui = "2026-12-20", jours = JOURS) {
  return render(<Mois adminPrefix={P} mois={mois} aujourdhui={aujourdhui} jours={jours} />);
}

describe("calendrier du mois", () => {
  it("publié : classe pleine + ✓ ; prévu : classe pointillée + ◷ ; chaque titre est un lien de fiche", () => {
    rendre();
    const pub = screen.getByRole("link", { name: /Article en ligne/ });
    expect(pub.className).toContain("cc-pub");
    expect(pub.className).toContain("cc-g");
    expect(pub.textContent).toContain("Publié");
    expect(pub.getAttribute("href")).toBe(`/fr/${P}/contenus/article/a-1`);

    const prevu = screen.getByRole("link", { name: /Sujet à venir/ });
    expect(prevu.className).toContain("cc-prevu");
    expect(prevu.className).toContain("cc-v");
    expect(prevu.textContent).toContain("Prévu");
    expect(prevu.getAttribute("href")).toBe(`/fr/${P}/contenus/article/s-9`);
  });

  it("écrit à relire : comme prévu, avec la mention", () => {
    rendre();
    const a = screen.getByRole("link", { name: /Texte écrit/ });
    expect(a.className).toContain("cc-prevu");
    expect(a.textContent).toContain("À relire");
    expect(a.getAttribute("href")).toBe(`/fr/${P}/contenus/article/j-4`);
  });

  it("jour du jour bordé, jours passés grisés, en-têtes de jours", () => {
    const { container } = rendre();
    expect(container.querySelectorAll(".cc-auj")).toHaveLength(1);
    expect(container.querySelectorAll(".cc-passe")).toHaveLength(19);
    expect(screen.getAllByRole("columnheader")).toHaveLength(7);
    expect(screen.getAllByRole("columnheader")[0]?.textContent).toContain("lundi");
  });

  it("légendes des états et des familles, un seul h1", () => {
    rendre();
    const etats = screen.getByLabelText("Légende des états");
    expect(within(etats).getByText(/Publié : couleur pleine et coche/)).toBeTruthy();
    expect(within(etats).getAllByText(/Prévu : fond blanc et pointillés/).length).toBeGreaterThan(
      0,
    );
    const fam = screen.getByLabelText("Légende des familles");
    for (const l of ["Guides", "Villes", "Actualités"])
      expect(within(fam).getByText(l)).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(document.querySelector("main")).toBeNull();
  });

  it("boutons mois précédent et suivant par ?mois=", () => {
    rendre("2026-01");
    expect(screen.getByRole("link", { name: /Décembre/ }).getAttribute("href")).toBe(
      `/fr/${P}/contenus/calendrier?mois=2025-12`,
    );
    expect(screen.getByRole("link", { name: /Février/ }).getAttribute("href")).toBe(
      `/fr/${P}/contenus/calendrier?mois=2026-02`,
    );
  });

  it("mois sans rien : texte court", () => {
    rendre("2026-03", "2026-12-20", []);
    expect(screen.getByText("Rien de prévu ni de publié ce mois-ci.")).toBeTruthy();
  });

  it("aucun bouton interdit ni écriture : uniquement des liens", () => {
    rendre();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});

describe("choix du mois", () => {
  it("?mois= invalide ou absent → mois courant", () => {
    for (const mauvais of [
      undefined,
      "",
      "2026-13",
      "2026-00",
      "abc",
      "2026-1",
      "1999-05",
      ["x"],
    ]) {
      expect(moisDemande(mauvais, "2026-12-20")).toBe("2026-12");
    }
    expect(moisDemande("2027-02", "2026-12-20")).toBe("2027-02");
  });

  it("bords de mois : décembre/janvier, février bissextile, 31 jours", () => {
    expect(moisVoisin("2026-12", 1)).toBe("2027-01");
    expect(moisVoisin("2026-01", -1)).toBe("2025-12");
    expect(bornesMois(2028, 2)).toEqual({ debut: "2028-02-01", fin: "2028-02-29" });
    expect(bornesMois(2026, 10)).toEqual({ debut: "2026-10-01", fin: "2026-10-31" });
  });

  it("changement d'heure : le dernier dimanche de mars et d'octobre reste une seule case", () => {
    const jours: JourCalendrier[] = [
      {
        jour: "2026-03-29",
        elements: [{ cle: "a-m", titre: "Mars", famille: "guide", etat: "publie" }],
      },
      {
        jour: "2026-10-25",
        elements: [{ cle: "a-o", titre: "Octobre", famille: "guide", etat: "publie" }],
      },
    ];
    for (const [mois, titre] of [
      ["2026-03", "Mars"],
      ["2026-10", "Octobre"],
    ] as const) {
      const { container, unmount } = rendre(mois, "2026-12-20", jours);
      expect(screen.getAllByRole("link", { name: new RegExp(titre) })).toHaveLength(1);
      const cases = container.querySelectorAll('[role="cell"]:not(.cc-vide)');
      expect(cases).toHaveLength(
        bornesMois(Number(mois.slice(0, 4)), Number(mois.slice(5))).fin.endsWith("31") ? 31 : 30,
      );
      unmount();
    }
  });
});
