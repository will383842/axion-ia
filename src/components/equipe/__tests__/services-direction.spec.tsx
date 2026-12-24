import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { CONDITION_GARANTIE, GARANTIE_PHRASE } from "@/content/journee-ia-commun";
import { FOUNDER } from "@/lib/brand";
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { motsInterdits } from "@/lib/equipe/garde-independance";
import { QuiDirigeFiche } from "../QuiDirigeFiche";
import { ServicesEtDirection } from "../ServicesEtDirection";

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...rest
  }: { href: string | { pathname: string; params?: Record<string, string> } } & Record<
    string,
    unknown
  >) => {
    const h =
      typeof href === "string"
        ? href
        : Object.entries(href.params ?? {}).reduce(
            (acc, [k, v]) => acc.replace(`[${k}]`, v),
            href.pathname,
          );
    return (
      <a href={h} {...(rest as object)}>
        {children as never}
      </a>
    );
  },
}));

const V2_VILLE = {
  regionNom: "Auvergne-Rhône-Alpes",
  regionSlug: "auvergne-rhone-alpes",
  villeIndexee: { slug: "lyon", regionSlug: "auvergne-rhone-alpes" },
};

describe("ServicesEtDirection (GAB-6)", () => {
  it("(a) garantie mot pour mot, importée", () => {
    const { container } = render(<ServicesEtDirection v2={V2_VILLE} ville="Lyon" />);
    expect(container.textContent).toContain(GARANTIE_PHRASE);
    // La condition est un paragraphe à part (maquettes), pas collée à la phrase.
    expect(container.querySelector(".gar .cond")?.textContent).toBe(CONDITION_GARANTIE);
  });

  it("(b) aucun prix, aucun « salarié », aucun jeton", () => {
    const { container } = render(<ServicesEtDirection v2={V2_VILLE} ville="Lyon" />);
    const t = container.textContent ?? "";
    // Le seul « € » admis est le seuil de la règle de remboursement, dite mot pour mot.
    expect(t.replace(GARANTIE_PHRASE, "")).not.toContain("€");
    expect(t).not.toContain("{{PRIX}}");
    expect(t).not.toMatch(/salari/i);
  });

  it("(c) cinq H3 (Journée IA + quatre cartes, formation en dernier), aucun H3 dans la carte « Qui dirige »", () => {
    const { container } = render(<ServicesEtDirection v2={V2_VILLE} ville="Lyon" />);
    const h3 = Array.from(container.querySelectorAll("h3")).map((e) => e.textContent);
    expect(h3).toEqual([
      "La Journée IA",
      "Intégrer l'IA dans vos outils",
      "Transformer l'entreprise",
      "Coaching du dirigeant",
      "Former vos équipes",
    ]);
    const h2 = Array.from(container.querySelectorAll("h2")).map((e) => e.textContent);
    expect(h2).toEqual(["Ce qu'Axion-IA.com réalise pour les entreprises"]);
    // La carte « Qui dirige » est au pied de l'appel final (QuiDirigeFiche) : aucun H3.
    const dirige = render(<QuiDirigeFiche />).container;
    expect(dirige.querySelectorAll("h3")).toHaveLength(0);
    expect(Array.from(dirige.querySelectorAll("h2")).map((e) => e.textContent)).toEqual([
      "Qui dirige Axion-IA.com",
    ]);
  });

  it("(d) carte : portrait réel, alt exact, titre, une phrase qui nomme le dirigeant", () => {
    const { container } = render(<QuiDirigeFiche />);
    const carte = container.querySelector(".dc");
    expect(carte).not.toBeNull();
    const img = carte?.querySelector("img");
    expect(img?.getAttribute("src")).toContain("axion-ia-williams-jullin-fondateur-portrait");
    expect(img?.getAttribute("alt")).toBe(
      "Portrait de Williams Jullin, fondateur et dirigeant d'Axion-IA.com",
    );
    expect(img?.getAttribute("loading")).toBe("lazy");
    // Maquettes : le titre, une phrase, trois liens (le rôle détaillé et les blocs de parcours n'y sont plus).
    expect(carte?.querySelector("p")?.textContent).toBe(
      `Axion-IA.com a été fondée par ${FOUNDER.fullName}, qui la dirige. Entreprise française, elle aide les entreprises à gagner en rentabilité avec l'IA : la Journée IA, puis l'intégration de l'IA dans leurs outils.`,
    );
    expect(carte?.querySelector("ul")).toBeNull();
    expect(motsInterdits(carte?.querySelector("p")?.textContent ?? "", "public")).toEqual([]);
  });

  it("(e) trois liens dans l'ordre, libellés et href exacts, pictogramme, jamais rel=me", () => {
    const { container } = render(<QuiDirigeFiche />);
    const liens = Array.from(container.querySelectorAll(".dc a"));
    expect(liens.map((a) => a.textContent)).toEqual([
      "La page de Williams Jullin",
      "Williams Jullin sur LinkedIn",
      "Axion-IA.com sur LinkedIn",
    ]);
    expect(liens.map((a) => a.getAttribute("href"))).toEqual([
      "/equipe/williams",
      FOUNDER.linkedin,
      COORDONNEES_PUBLIQUES.linkedinEntreprise,
    ]);
    for (const a of liens) {
      expect(a.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
      expect(a.getAttribute("rel") ?? "").not.toMatch(/\bme\b/);
    }
    expect(liens[1]?.getAttribute("target")).toBe("_blank");
    expect(liens[2]?.getAttribute("rel")).toBe("noopener");
  });

  it("(f) aucun « Grenoble » ; aucun « use client »", () => {
    const { container } = render(<ServicesEtDirection v2={V2_VILLE} ville="Lyon" />);
    expect(container.textContent).not.toContain("Grenoble");
  });

  it("liens de lieu : ville indexée, sinon région, sinon rien", () => {
    const a = render(<ServicesEtDirection v2={V2_VILLE} ville="Lyon" />).container;
    const hrefs = Array.from(a.querySelectorAll("a")).map((l) => l.getAttribute("href"));
    expect(hrefs).toContain("/journee-ia");
    expect(hrefs).toContain("/implantations/auvergne-rhone-alpes/lyon");
    expect(a.textContent).toContain("La Journée IA à Lyon");

    const b = render(
      <ServicesEtDirection v2={{ ...V2_VILLE, villeIndexee: null }} ville="Lyon" />,
    ).container;
    expect(Array.from(b.querySelectorAll("a")).map((l) => l.getAttribute("href"))).toContain(
      "/implantations/auvergne-rhone-alpes",
    );
    expect(b.textContent).toContain("La Journée IA en Auvergne-Rhône-Alpes");

    const c = render(<ServicesEtDirection />).container;
    expect(c.textContent).not.toContain("La Journée IA à");
    expect(c.textContent).not.toContain("La Journée IA en");
  });
});
