// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CampaignRow } from "@/server/actions/content-gen/coverage";
import type { JourCalendrier } from "../../calendrier-donnees";
import { CampagnesEnCours, pourcentage } from "../CampagnesEnCours";
import { bornesSemaine } from "../bornes-semaine";
import { Semaine } from "../Semaine";
import { LigneEtat, Tuiles } from "../Tuiles";

const P = "pfx-essai";

function campagne(o: Partial<CampaignRow>): CampaignRow {
  return {
    id: "c1",
    name: "Villes de l'Isère",
    publishedCount: 5,
    totalTargetCount: 20,
    endDate: new Date("2027-01-12T10:00:00Z"),
    ...o,
  } as CampaignRow;
}

describe("Tuiles", () => {
  it("affiche les chiffres et mène aux bonnes pages", () => {
    render(
      <Tuiles adminPrefix={P} aRelire={7} campagnesEnCours={2} publiesSemaine={3} bloques={1} />,
    );
    const liens = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(liens).toEqual([
      `/fr/${P}/contenus/relire`,
      `/fr/${P}/contenus/campagnes`,
      `/fr/${P}/contenus/publies`,
      `/fr/${P}/contenus/relire#bloques`,
    ]);
    expect(screen.getByText("7")).toBeTruthy();
    expect(screen.getByText("campagnes en cours")).toBeTruthy();
    expect(screen.getByText("publiés cette semaine")).toBeTruthy();
    expect(screen.queryByText(/Tout est à jour/)).toBeNull();
  });

  it("état vide : « Tout est à jour »", () => {
    render(
      <Tuiles adminPrefix={P} aRelire={0} campagnesEnCours={0} publiesSemaine={0} bloques={0} />,
    );
    expect(screen.getByText(/Tout est à jour/)).toBeTruthy();
  });
});

describe("LigneEtat", () => {
  it("dit « Tout tourne normalement » ou « En pause »", () => {
    const { rerender } = render(<LigneEtat enPause={false} />);
    expect(screen.getByText(/Tout tourne normalement/)).toBeTruthy();
    rerender(<LigneEtat enPause />);
    expect(screen.getByText(/En pause/)).toBeTruthy();
    expect(screen.queryByText(/Tout tourne normalement/)).toBeNull();
  });
});

describe("CampagnesEnCours", () => {
  it("barre publiés / cibles et date de fin", () => {
    render(<CampagnesEnCours adminPrefix={P} campagnes={[campagne({})]} />);
    const barre = screen.getByRole("progressbar");
    expect(barre.getAttribute("aria-valuenow")).toBe("5");
    expect(barre.getAttribute("aria-valuemax")).toBe("20");
    expect(screen.getByText("5 / 20 publiés")).toBeTruthy();
    expect(screen.getByText("fin le 12 janvier")).toBeTruthy();
  });

  it("aucune campagne : lien vers la création", () => {
    render(<CampagnesEnCours adminPrefix={P} campagnes={[]} />);
    expect(screen.getByRole("link").getAttribute("href")).toBe(
      `/fr/${P}/contenus/campagnes#nouvelle`,
    );
  });

  it("pourcentage borné, sans division par zéro", () => {
    expect(pourcentage(5, 20)).toBe(25);
    expect(pourcentage(30, 20)).toBe(100);
    expect(pourcentage(3, 0)).toBe(0);
  });
});

describe("Semaine", () => {
  const jours: JourCalendrier[] = [
    {
      jour: "2026-12-21",
      elements: [{ cle: "a-x1", titre: "Guide publié", famille: "guide", etat: "publie" }],
    },
    {
      jour: "2026-12-22",
      elements: [{ cle: "s-p9", titre: "Sujet prévu", famille: "actualite", etat: "prevu" }],
    },
  ];

  it("chaque titre est un lien vers sa fiche ; publié ≠ prévu", () => {
    const { container } = render(<Semaine adminPrefix={P} jours={jours} aujourdhui="2026-12-21" />);
    expect(screen.getByRole("link", { name: "Guide publié" }).getAttribute("href")).toBe(
      `/fr/${P}/contenus/article/a-x1`,
    );
    expect(screen.getByRole("link", { name: "Sujet prévu" }).getAttribute("href")).toBe(
      `/fr/${P}/contenus/article/s-p9`,
    );
    expect(container.querySelectorAll(".cc-pub")).toHaveLength(1);
    expect(container.querySelectorAll(".cc-prevu")).toHaveLength(1);
    expect(container.querySelectorAll(".cc-auj")).toHaveLength(1);
    expect(within(container).getByText(/Publié/)).toBeTruthy();
  });
});

describe("bornesSemaine", () => {
  it("lundi à dimanche", () => {
    expect(bornesSemaine("2026-12-20")).toEqual({ debut: "2026-12-14", fin: "2026-12-20" });
    expect(bornesSemaine("2026-12-21")).toEqual({ debut: "2026-12-21", fin: "2026-12-27" });
  });
});
