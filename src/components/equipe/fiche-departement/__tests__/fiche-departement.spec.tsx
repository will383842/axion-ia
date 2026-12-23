import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import {
  cleSecteurDepuisLibelle,
  type FicheDepartement as Fiche,
} from "@/server/equipe/fiche-departement/schema";
import { SECTOR_IA_OPPORTUNITIES } from "@/content/ville-tissu-data";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...r }: { href: unknown; children: ReactNode }) => (
    <a href={typeof href === "string" ? href : JSON.stringify(href)} {...r}>
      {children}
    </a>
  ),
}));

import { FicheDepartement, FicheDepartementResume } from "../FicheDepartement";

const preuve = (n: number) => ({
  url: `https://www.insee.fr/fr/statistiques/${n}`,
  organisme: "Insee",
  extrait: "extrait",
  consulteLe: "2026-12-01",
});
const sect = (i: number) => ({
  cle: cleSecteurDepuisLibelle(SECTOR_IA_OPPORTUNITIES[i]!.labelFr),
  preuve: preuve(i),
});
const fiche: Fiche = {
  version: 1,
  code: "38",
  secteurs: [sect(0), sect(1), sect(2), sect(3)],
  metiers: [
    { libelle: "Technicien de maintenance", preuve: preuve(1) },
    { libelle: "Comptable", preuve: preuve(2) },
  ],
  villes: [
    { nom: "Villeinconnue", slug: null, preuve: preuve(3) },
    { nom: "Autre", slug: null, preuve: null },
  ],
  chiffres: [
    {
      id: "population",
      libelle: "Population",
      valeur: 1271000,
      unite: "habitants",
      perimetre: "departement",
      annee: 2023,
      preuve: preuve(10),
    },
    {
      id: "taux_chomage",
      libelle: "Taux de chômage",
      valeur: 6.4,
      unite: "%",
      perimetre: "departement",
      annee: 2025,
      preuve: preuve(11),
    },
  ],
  controle: { le: "2026-12-01", essais: 1, prochainEssaiLe: null, motifs: [] },
};

const INTERDITS = /apporteur|provisoire|Axion-IA(?!\.com)/i;

describe("FicheDepartement", () => {
  it("chaque chiffre affiché a son année et un lien source", () => {
    const { container } = render(<FicheDepartement fiche={fiche} />);
    const items = container.querySelectorAll("[data-fiche-chiffres] > li");
    expect(items).toHaveLength(2);
    for (const li of items) {
      expect(li.textContent).toMatch(/\(20\d\d\)/);
      const a = li.querySelector("a[href^='https://']");
      expect(a).not.toBeNull();
      expect(a?.getAttribute("rel")).toContain("noopener");
    }
  });
  it("ne contient pas de mot interdit et dit « partout en France »", () => {
    const { container } = render(<FicheDepartement fiche={fiche} />);
    expect(container.textContent).not.toMatch(INTERDITS);
    expect(container.textContent).toContain("Nous intervenons partout en France");
  });
});

describe("clés uniques", () => {
  it("deux chiffres de même id et deux métiers de même libellé : tout est affiché, aucun avertissement", () => {
    const erreur = vi.spyOn(console, "error").mockImplementation(() => {});
    const c = fiche.chiffres[0]!;
    const m = fiche.metiers[0]!;
    const { container } = render(
      <FicheDepartement
        fiche={{
          ...fiche,
          chiffres: [c, { ...c, valeur: 5 }],
          metiers: [m, { ...m }],
          villes: [fiche.villes[0]!, { ...fiche.villes[0]! }],
        }}
      />,
    );
    expect(container.querySelectorAll("[data-fiche-chiffres] > li")).toHaveLength(2);
    expect(container.querySelectorAll("[data-fiche-metiers] > li")).toHaveLength(2);
    expect(container.querySelectorAll("[data-fiche-villes] > li")).toHaveLength(2);
    expect(erreur).not.toHaveBeenCalled();
    erreur.mockRestore();
  });
  it("l'intertitre des métiers ne promet pas de recrutement", () => {
    const { container } = render(<FicheDepartement fiche={fiche} />);
    expect(container.textContent).toContain("Les métiers du département");
    expect(container.textContent).not.toContain("recrutent");
  });
});

describe("FicheDepartementResume", () => {
  it("affiche 3 secteurs au plus, un lien, aucun chiffre ni source", () => {
    const { container } = render(<FicheDepartementResume fiche={fiche} nomDepartement="Isère" />);
    expect(container.querySelectorAll("li")).toHaveLength(3);
    expect(container.textContent).not.toMatch(/\d{3}/);
    expect(container.querySelector("a[href^='https://']")).toBeNull();
    expect(container.textContent).not.toMatch(INTERDITS);
  });
  it("moins de 2 secteurs : rien", () => {
    const { container } = render(
      <FicheDepartementResume fiche={{ ...fiche, secteurs: [sect(0)] }} nomDepartement="Isère" />,
    );
    expect(container.innerHTML).toBe("");
  });
});

describe("aucun JavaScript client", () => {
  it("ni « use client » ni crochet React", () => {
    const src = readFileSync(
      join(process.cwd(), "src/components/equipe/fiche-departement/FicheDepartement.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/["']use client["']/);
    expect(src).not.toMatch(/\buse(State|Effect|Ref|Memo)\b/);
  });
});
