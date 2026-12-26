import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ObjectifsTendance } from "../_v2/ObjectifsTendance";
import type { LigneObjectif, VueObjectifs } from "@/server/seo-pilotage/lecture-unique/objectifs";

const ligne = (surcharge: Partial<LigneObjectif> = {}): LigneObjectif => ({
  cle: "clics",
  titre: "Clics Google sur 28 jours",
  explication: "x",
  unite: "nombre",
  meilleur: "haut",
  actuelle: 1200,
  il28: 1000,
  il90: 800,
  depart: 800,
  cible: 1040,
  attendu: 1000,
  echeanceLe: "2027-03-08",
  feu: "ok",
  tendance: "progresse",
  phrase: "Ça progresse : de 1 000 à 1 200 en 28 jours.",
  cause: null,
  masquee: false,
  masqueIl28: false,
  masqueIl90: false,
  onglet: "google",
  echantillon: null,
  importPages: null,
  libelleMesure: null,
  etalonnage: null,
  courbe: {
    jours: ["2026-10-24", "2026-11-26", "2026-12-24", "2027-01-22"],
    valeurs: [800, 900, 1000, 1200],
    trajectoire: [800, 850, 900, 1000],
  },
  ...surcharge,
});
const vue = (l: LigneObjectif): VueObjectifs => ({
  genereLe: "2027-01-25T10:00:00.000Z",
  finFenetre: "2027-01-22",
  lignes: [l],
});

describe("ObjectifsTendance", () => {
  it("affiche valeurs, cible, courbe SVG et phrase", () => {
    const { container } = render(<ObjectifsTendance vue={vue(ligne())} base="/b" />);
    expect(screen.getByText("Objectifs et tendance")).toBeDefined();
    expect(screen.getByText(/Ça progresse/)).toBeDefined();
    expect(screen.getByText("Sur la trajectoire")).toBeDefined();
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.textContent?.replace(/\s/g, " ")).toContain("1 040");
  });

  it("donnée absente : « indisponible », jamais 0 ; feu neutre", () => {
    const { container } = render(
      <ObjectifsTendance
        vue={vue(
          ligne({
            actuelle: null,
            il28: null,
            il90: null,
            cible: null,
            feu: "indisponible",
            tendance: "inconnue",
            phrase: "Tendance indisponible : pas de valeur lisible.",
            courbe: { jours: ["a", "b"], valeurs: [null, null], trajectoire: [null, null] },
          }),
        )}
        base="/b"
      />,
    );
    expect(screen.getAllByText("indisponible").length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText("Indisponible")).toBeDefined();
    expect(container.textContent).not.toMatch(/\b0\b/);
  });

  it("prospects sous le seuil : « moins de 3 »", () => {
    render(
      <ObjectifsTendance
        vue={vue(ligne({ cle: "prospects", actuelle: null, masquee: true, feu: "indisponible" }))}
        base="/b"
      />,
    );
    expect(screen.getByText("moins de 3")).toBeDefined();
  });

  it("recule : feu « Recule » et lien vers la cause", () => {
    render(
      <ObjectifsTendance
        vue={vue(
          ligne({
            feu: "alerte",
            tendance: "recule",
            cause: { texte: "Cause probable : motif.", onglet: "google" },
          }),
        )}
        base="/b"
      />,
    );
    expect(screen.getByText("Recule")).toBeDefined();
    expect(screen.getByRole("link", { name: "Voir la cause" }).getAttribute("href")).toBe(
      "/b?onglet=google#sec-resultats",
    );
  });

  it("vue illisible : indisponible, pas de carte", () => {
    render(<ObjectifsTendance vue={null} base="/b" />);
    expect(screen.getByText(/indisponibles/)).toBeDefined();
  });

  it("« moins de 3 » seulement pour la valeur réellement masquée", () => {
    const { container } = render(
      <ObjectifsTendance
        vue={vue(
          ligne({ cle: "prospects", il28: null, masqueIl28: true, il90: null, masqueIl90: false }),
        )}
        base="/b"
      />,
    );
    const t = container.textContent ?? "";
    expect(t).toContain("Il y a 28 joursmoins de 3");
    expect(t).toContain("Il y a 90 joursindisponible");
  });
});
