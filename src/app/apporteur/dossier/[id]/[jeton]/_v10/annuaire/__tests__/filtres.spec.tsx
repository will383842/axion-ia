// « Quel métier ? » et « Quelle taille ? » : pastilles sans JavaScript, une seule source pour les
// valeurs (les listes de `filtres/`), le choix reste marqué.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FILTRES_DISPONIBLES } from "@/features/apporteurs-reseau/annuaire/filtres/disponibles";
import { FAMILLES_METIERS } from "@/features/apporteurs-reseau/annuaire/filtres/metiers";
import { TAILLES } from "@/features/apporteurs-reseau/annuaire/filtres/tailles";

import { FiltresTrouver } from "../Filtres";

const rendre = (metier = "", taille = "") =>
  renderToStaticMarkup(<FiltresTrouver metier={metier} taille={taille} />);
const html = rendre();
const pastilles = [...html.matchAll(/<label[^>]*>[\s\S]*?<\/label>/g)].map((m) =>
  m[0].replace(/<[^>]+>/g, "").trim(),
);
const valeurs = (nom: string) =>
  [...html.matchAll(new RegExp(`name="${nom}"[^>]*value="([^"]*)"`, "g"))].map((m) => m[1]);
const choisis = (h: string) =>
  [...h.matchAll(/<input [^>]*checked=""[^>]*>/g)].map((m) => /value="([^"]*)"/.exec(m[0])![1]);

describe("une seule constante", () => {
  it("fausse, et plus de seconde constante", () => {
    expect(FILTRES_DISPONIBLES).toBe(false);
    expect(existsSync(join(__dirname, "../filtres-canal.ts"))).toBe(false);
    const vue = readFileSync(join(__dirname, "../VueTrouver.tsx"), "utf8");
    expect(vue).not.toContain("CANAL_SAIT_FILTRER");
  });
});

describe("pastilles", () => {
  it("les libellés, dans l'ordre", () => {
    expect(pastilles).toEqual([
      "Tous",
      "Artisans",
      "Commerces",
      "Restaurants",
      "Garages",
      "Cabinets",
      "Industrie",
      "Associations",
      "Toutes",
      "Très petite, moins de 10 personnes",
      "Petite, 10 à 49",
      "Moyenne, 50 à 249",
      "Grande, 250 et plus",
    ]);
    expect(html).toContain("Quel métier ?");
    expect(html).toContain("Quelle taille ?");
  });

  it("les valeurs sont celles des calculs, « toutes » n'envoie rien", () => {
    expect(valeurs("metier")).toEqual(["", ...Object.keys(FAMILLES_METIERS)]);
    expect(valeurs("taille")).toEqual(["", ...Object.keys(TAILLES)]);
    expect(html).not.toContain("tres_petite");
  });

  it("toutes visibles, sans défilement de côté, 18 px et 48 px", () => {
    expect(html).toContain("flex-wrap");
    expect(html).not.toMatch(/overflow-x|nowrap/);
    expect(html).toContain("min-h-[48px]");
    expect(html).toContain("text-[18px]");
  });

  it("sans JavaScript : des boutons radio, « Tous » et « Toutes » choisis", () => {
    expect(html.match(/type="radio"/g)).toHaveLength(13);
    expect(choisis(html)).toEqual(["", ""]);
  });

  it("le choix reste marqué ; une valeur inconnue revient à « Tous »", () => {
    expect(choisis(rendre("garages", "petite"))).toEqual(["garages", "petite"]);
    expect(choisis(rendre("xx", "constructor"))).toEqual(["", ""]);
  });
});
