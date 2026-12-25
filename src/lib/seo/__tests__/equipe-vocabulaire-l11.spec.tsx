/**
 * L11 : « Collaborateur d'Axion-IA.com » fait partie de l'équipe ; jamais le mot « membre » dans un texte
 * visible (décision de Will, 13/12/2026) ; le hub est une ItemList ; llms.txt ouvre sur « l'équipe ».
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LIGNE_EQUIPE, LIGNE_STATUT, PiedFiche } from "@/components/equipe/PiedFiche";
import { sectionCollaborateursLlms } from "@/app/_llms/collaborateurs";
import { buildEquipeHubJsonLd } from "@/lib/seo/equipe-hub-jsonld";
import { HUB_TITRE } from "@/content/equipe/hub";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: unknown }) => (
    <a href={typeof href === "string" ? `/fr${href}` : "/fr/x"}>{children as never}</a>
  ),
}));

const MEMBRE = /\bmembres?\b/i;

describe("pied de fiche : rattachement à l'équipe, dans le HTML initial", () => {
  it("fiche d'un collaborateur : « Fait partie de l'équipe Axion-IA.com » et « Toute l'équipe », sans « membre »", () => {
    for (const v2 of [{ sansRecrutement: true, miseAJour: "2026-12-01" }, {}]) {
      const html = renderToStaticMarkup(<PiedFiche v2={v2} />);
      expect(html).toContain("Fait partie de l&#x27;équipe Axion-IA.com");
      expect(html).not.toMatch(MEMBRE);
    }
    expect(renderToStaticMarkup(<PiedFiche v2={{}} />)).toContain("Toute l&#x27;équipe");
    expect(LIGNE_EQUIPE).toBe("Fait partie de l'équipe Axion-IA.com.");
    expect(LIGNE_STATUT).not.toMatch(MEMBRE);
  });
});

describe("hub /fr/equipe", () => {
  const graphe = buildEquipeHubJsonLd([
    { slug: "williams", estDirigeantPrincipal: true },
    { slug: "camille", estDirigeantPrincipal: false },
  ]);
  it("titre « L'équipe Axion-IA.com » sans « membre » ; CollectionPage + ItemList liant chaque fiche", () => {
    expect(HUB_TITRE).toMatch(/^L'équipe (d')?Axion-IA\.com$/);
    expect(HUB_TITRE).not.toMatch(MEMBRE);
    const types = graphe.map((n) => n["@type"]);
    expect(types).toContain("CollectionPage");
    const liste = graphe.find((n) => n["@type"] === "ItemList") as { itemListElement: unknown[] };
    expect(liste.itemListElement).toHaveLength(2);
    expect(JSON.stringify(liste)).toContain("/fr/equipe/camille");
    expect(JSON.stringify(graphe)).not.toMatch(/worksFor|"employee"/);
    expect(JSON.stringify(graphe)).not.toMatch(MEMBRE);
  });
});

describe("llms.txt", () => {
  it("la section s'ouvre sur « Voici l'équipe Axion-IA.com »", () => {
    const t = sectionCollaborateursLlms(
      [{ slug: "camille", titre: "Camille, collaboratrice Axion-IA.com", genre: "collaboratrice" }],
      "https://axion-ia.com",
      30,
    );
    expect(t).toContain("voici l’équipe Axion-IA.com, fondée et dirigée par Williams Jullin");
    expect(t).not.toMatch(MEMBRE);
  });
});
