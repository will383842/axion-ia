import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { CONDITION_GARANTIE, GARANTIE_PHRASE } from "@/content/journee-ia-commun";
import { ServicesEtDirection } from "../ServicesEtDirection";
import { SectionsPersonneA } from "../SectionsPersonneA";
import { RubanFiche } from "../PreuvesFiche";
import type { ContenuV2 } from "@/lib/equipe/contenu";

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: unknown } & Record<string, unknown>) => (
    <a href={typeof href === "string" ? href : "/x"} {...(rest as object)}>
      {children as never}
    </a>
  ),
}));

const compte = (t: string, re: RegExp) => (t.match(re) ?? []).length;

describe("gabarit « Journée IA d'abord » (lot B)", () => {
  it("formation en dernière carte, au plus 3 mentions, pas plus que la Journée IA", () => {
    const { container } = render(<ServicesEtDirection />);
    const h3 = Array.from(container.querySelectorAll("h3")).map((e) => e.textContent);
    expect(h3[0]).toBe("La Journée IA");
    expect(h3.at(-1)).toBe("Former vos équipes");
    expect(h3).toContain("Transformer l'entreprise");
    const t = container.textContent ?? "";
    const formation = compte(t, /\bformations?\b|\bformer\b/gi);
    const journee = compte(t, /Journée IA/g);
    expect(formation).toBeLessThanOrEqual(3);
    expect(formation).toBeLessThanOrEqual(journee);
  });

  it("pastilles sans heure, attestation, Bras droit IA, remboursement importé", () => {
    const { container } = render(<ServicesEtDirection />);
    const t = container.textContent ?? "";
    expect(container.querySelectorAll(".pj li")).toHaveLength(4);
    expect(t).toContain("Audit de vos tâches");
    expect(t).toContain("Rapport chiffré, en heures et en euros");
    expect(t).not.toMatch(/jours ouvrés/);
    expect(t).toContain("attestation de formation nominative");
    expect(t).toContain("Bras droit IA");
    expect(t).toContain(GARANTIE_PHRASE);
    expect(t).toContain(CONDITION_GARANTIE);
    expect(t).not.toMatch(/\d ?h\b/i);
    expect(t).not.toMatch(/gratuit|offert|payant|45 ?min|\bun an\b|1 an/i);
    expect(t).not.toMatch(/gratuitement/i);
    expect(t).not.toMatch(/\bmembre|depuis 2023|indépendant|Grenoble/i);
    // « Axion-IA.com » jamais seul : aucune occurrence nue de la marque.
    expect(t.replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("le bloc n'est pas du texte de la personne : aucune origine « personne »", () => {
    const { container } = render(<ServicesEtDirection />);
    expect(container.querySelector('[data-origine="personne"]')).toBeNull();
  });

  it("services juste après « En bref », avant parcours et secteurs", () => {
    const v2 = {
      presentation: "Texte.",
      secteurs: [{ nom: "BTP", slug: "btp" }],
      langues: [],
      etapes: [{ titre: "A", texte: "B" }],
      arrivee: {
        moisAnnee: "mars 2024",
        moisAnneeCourt: "mars 2024",
        aaaaMm: "2024-03",
        annee: 2024,
      },
    } as unknown as ContenuV2;
    const { container } = render(
      <SectionsPersonneA
        personne={{ prenom: "Ana", accord: "f" }}
        v2={v2}
        apresPresentation={<section id="services" />}
      />,
    );
    const ids = Array.from(container.querySelectorAll("section[id]")).map((e) => e.id);
    expect(ids.indexOf("presentation")).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf("services")).toBe(ids.indexOf("presentation") + 1);
    const apres = ids.slice(ids.indexOf("services") + 1);
    expect(apres.length).toBeGreaterThan(0);
  });

  it("ruban avec lieux : formation reste en dernier", () => {
    const { container } = render(<RubanFiche secteurs={["BTP"]} lieux={["Lyon", "Annecy"]} />);
    const lieux = Array.from(container.querySelectorAll(".b-ter ul:first-of-type li:not(.d)")).map(
      (e) => e.textContent,
    );
    expect(lieux).toEqual(["Lyon", "Annecy"]);
    const mots = Array.from(container.querySelectorAll(".b-sol ul:first-of-type li:not(.d)")).map(
      (e) => e.textContent,
    );
    expect(mots.slice(-4)).toEqual(["Journée IA", "Intégration", "Transformation", "Formation"]);
  });

  it("carte Former : lien au nom explicite", () => {
    const { container } = render(<ServicesEtDirection />);
    const liens = Array.from(container.querySelectorAll("a")).map((a) => a.textContent);
    expect(liens).toContain("Les formations");
    expect(liens).not.toContain("En savoir plus");
  });

  it("ruban : formation en dernier", () => {
    const { container } = render(<RubanFiche secteurs={["BTP"]} lieux={[]} />);
    const mots = Array.from(container.querySelectorAll("ul:first-of-type li:not(.d)")).map(
      (e) => e.textContent,
    );
    expect(mots.slice(-4)).toEqual(["Journée IA", "Intégration", "Transformation", "Formation"]);
  });
});
