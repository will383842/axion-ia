// @vitest-environment jsdom
// Un sujet « prévu » dont le jour est passé se lit « Pas écrit » (accueil et calendrier).
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Semaine } from "../accueil/Semaine";
import { Mois } from "../calendrier/Mois";
import type { JourCalendrier } from "../contrat";

vi.mock("../calendrier/calendrier.css", () => ({}));
afterEach(cleanup);

const jour = (j: string, nom: string, etat: "prevu" | "a_relire" = "prevu"): JourCalendrier => ({
  jour: j,
  elements: [{ cle: `s-${nom}`, titre: nom, famille: "guide", etat }],
});

const JOURS: JourCalendrier[] = [
  jour("2026-12-19", "Hier"),
  jour("2026-12-18", "Relecture", "a_relire"),
  jour("2026-12-20", "Ce jour"),
  jour("2026-12-21", "Demain"),
];

const VUES = {
  calendrier: () => <Mois adminPrefix="px" mois="2026-12" aujourdhui="2026-12-20" jours={JOURS} />,
  accueil: () => <Semaine adminPrefix="px" aujourdhui="2026-12-20" jours={JOURS} />,
};

describe.each(Object.entries(VUES))("sujet prévu, %s", (_nom, vue) => {
  it("jour passé : « Pas écrit », lu et visible, style gris, lien gardé", () => {
    render(vue());
    const a = screen.getByRole("link", { name: /Hier/ });
    expect(a.querySelector(".cc-sr")?.textContent).toContain("Pas écrit");
    expect(a.querySelector('[aria-hidden="true"]')?.textContent).toContain("Pas écrit");
    expect(a.textContent).not.toContain("Prévu");
    expect(a.className).toContain("cc-manque");
    expect(a.className).not.toContain("cc-prevu");
    expect(a.getAttribute("href")).toBe("/fr/px/contenus/article/s-Hier");
  });

  it("aujourd'hui, futur et « à relire » passé ne changent pas", () => {
    render(vue());
    for (const [nom, etat] of [
      ["Ce jour", "Prévu"],
      ["Demain", "Prévu"],
      ["Relecture", "À relire"],
    ] as const) {
      const a = screen.getByRole("link", { name: new RegExp(nom) });
      expect(a.textContent).toContain(etat);
      expect(a.textContent).not.toContain("Pas écrit");
      expect(a.className).toContain("cc-prevu");
    }
  });
});

describe("légende du calendrier", () => {
  it("explique « Pas écrit »", () => {
    render(VUES.calendrier());
    expect(screen.getByLabelText("Légende des états").textContent).toContain(
      "Pas écrit : jour passé sans texte",
    );
  });
});
