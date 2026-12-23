import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import type { FichePublique } from "@/lib/equipe";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...r}>
      {children}
    </a>
  ),
}));

import { CSS_SCENE } from "@/components/carte-france/scene-css";
import { EquipePartoutEnFrance } from "../EquipePartoutEnFrance";

const fiche = (p: Partial<FichePublique> & { slug: string }): FichePublique => ({
  categorie: "apporteur",
  estDirigeantPrincipal: false,
  accord: "f",
  fonction: "",
  reponseQui: "",
  afficherSurCarte: true,
  nom: p.slug.charAt(0).toUpperCase() + p.slug.slice(1),
  initiales: "X",
  ...p,
});

const PROFILS: Array<[string, FichePublique[]]> = [
  ["une seule personne", [fiche({ slug: "alice", ville: "Lyon", departement: "69" })]],
  [
    "plusieurs villes, deux accords",
    [
      fiche({ slug: "alice", ville: "Lyon", departement: "69" }),
      fiche({ slug: "bruno", accord: "m", ville: "Nice", departement: "06" }),
      fiche({ slug: "chloe", accord: "n", ville: "Lille", departement: "59" }),
    ],
  ],
  [
    "amas dans la même ville + outre-mer + ville masquée",
    [
      fiche({ slug: "alice", ville: "Lyon", departement: "69" }),
      fiche({ slug: "bruno", accord: "m", ville: "Lyon", departement: "69" }),
      fiche({ slug: "dora", departement: "38" }),
      fiche({ slug: "eli", accord: "m", ville: "Saint-Denis", departement: "974" }),
    ],
  ],
];

describe("EquipePartoutEnFrance", () => {
  it("aucune fiche : ne rend rien", () => {
    const { container } = render(<EquipePartoutEnFrance fiches={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("fiches sans lieu exploitable : ne rend rien", () => {
    const { container } = render(<EquipePartoutEnFrance fiches={[fiche({ slug: "alice" })]} />);
    expect(container.innerHTML).toBe("");
  });

  it.each(PROFILS)("%s : carte, liens fiche, lien /equipe, pas de photo", (_n, fiches) => {
    const { container } = render(<EquipePartoutEnFrance fiches={fiches} />);
    expect(container.querySelector("h2")?.textContent).toBe(
      "Votre interlocuteur Axion-IA.com près de chez vous",
    );
    expect(container.querySelectorAll("[data-carte-france-unique]")).toHaveLength(1);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector('a[href="/equipe"]')).not.toBeNull();
    for (const f of fiches) {
      expect(container.querySelector(`a[href="/fr/equipe/${f.slug}"]`)).not.toBeNull();
    }
  });

  it("vocabulaire : jamais apporteur, indépendant, réseau, commercial", () => {
    const tous = PROFILS[2]![1];
    const { container } = render(<EquipePartoutEnFrance fiches={tous} />);
    expect(container.textContent ?? "").not.toMatch(/apporteur|ind[ée]pendant|réseau|commercial/i);
  });

  it("ratio réservé : aucun saut de mise en page (CLS 0)", () => {
    const { container } = render(<EquipePartoutEnFrance fiches={PROFILS[1]![1]} />);
    expect(container.querySelector(".cfu-scene .cfu-calque > svg")).not.toBeNull();
    expect(CSS_SCENE).toMatch(/\.cfu-scene\{[^}]*aspect-ratio:/);
  });

  it("composant serveur : aucun « use client », aucun hook", () => {
    const src = readFileSync(join(__dirname, "../EquipePartoutEnFrance.tsx"), "utf8");
    expect(src).not.toMatch(/["']use client["']/);
    expect(src).not.toMatch(/\buse(State|Effect|Ref)\b/);
  });

  it("moins de 5 personnes : pas de grand compteur ; 5 et plus : compteur", () => {
    const { container } = render(<EquipePartoutEnFrance fiches={PROFILS[2]![1]} />);
    expect(container.querySelector('[data-testid="equipe-france-chiffres"]')).toBeNull();
    const cinq = ["a", "b", "c", "d", "e"].map((s, i) =>
      fiche({ slug: s, ville: `V${i}`, departement: ["69", "06", "59", "33", "13"][i]! }),
    );
    const r = render(<EquipePartoutEnFrance fiches={cinq} />);
    expect(r.container.querySelector('[data-testid="equipe-france-chiffres"]')).not.toBeNull();
  });

  it("chaque point est un lien de 44 px vers la fiche, posé par la carte de référence", () => {
    const { container } = render(<EquipePartoutEnFrance fiches={PROFILS[1]![1]} />);
    const liens = [...container.querySelectorAll(".pt[data-point] a.dot")];
    expect(liens.map((a) => a.getAttribute("href")).sort()).toEqual([
      "/fr/equipe/alice",
      "/fr/equipe/bruno",
      "/fr/equipe/chloe",
    ]);
    // Taille CALCULÉE sur chaque lien rendu, feuilles de la carte appliquées ; la taille à l'écran, zoom compris, et
    // le non-chevauchement des noms sont mesurés dans `tests/e2e/carte-partout-la-meme.spec.ts`.
    for (const a of liens) {
      const { width, height } = getComputedStyle(a);
      expect([width, height], a.getAttribute("href")!).toEqual(["44px", "44px"]);
    }
  });

  it("la carte est nommée par le titre h2 de la section", () => {
    const { container } = render(<EquipePartoutEnFrance fiches={PROFILS[1]![1]} />);
    const id = container
      .querySelector("figure[data-carte-france-unique]")!
      .getAttribute("aria-labelledby");
    expect(id).toBeTruthy();
    expect(container.querySelector("h2")!.id).toBe(id);
  });

  it("200 personnes : un point chacune, aucune photo, aucun plantage", () => {
    const deps = ["69", "06", "59", "33", "13", "31", "67", "44", "35", "75"];
    const tous = Array.from({ length: 200 }, (_, i) =>
      fiche({ slug: `p${i}`, ville: `Ville${i % 40}`, departement: deps[i % deps.length]! }),
    );
    const { container } = render(<EquipePartoutEnFrance fiches={tous} />);
    expect(container.querySelectorAll("[data-point]")).toHaveLength(200);
    expect(container.querySelector("img")).toBeNull();
  });
});
