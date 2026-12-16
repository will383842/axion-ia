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
    expect(container.querySelector("h2")?.textContent).toBe("Une équipe partout en France");
    expect(container.querySelectorAll("svg[role=group]")).toHaveLength(1);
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
    const cadre = container.querySelector("svg")!.parentElement!;
    expect(cadre.getAttribute("style")).toContain("aspect-ratio");
  });

  it("composant serveur : aucun « use client », aucun hook", () => {
    const src = readFileSync(join(__dirname, "../EquipePartoutEnFrance.tsx"), "utf8");
    expect(src).not.toMatch(/["']use client["']/);
    expect(src).not.toMatch(/\buse(State|Effect|Ref)\b/);
  });
});
