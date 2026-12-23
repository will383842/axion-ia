// GAB-7 — BlocAvis sur une fiche d'équipe : titre et chapeau exacts, liens chauds (jamais le bleu),
// rien sous 3 avis, comportement par défaut inchangé.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const vitrine = vi.hoisted(() => ({ avisPourBloc: vi.fn() }));
vi.mock("@/server/reviews/vitrine", () => vitrine);
vi.mock("@/components/reviews/ReviewCard", () => ({
  ReviewCard: ({ review }: { review: { id: string } }) => <span>{review.id}</span>,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...rest
  }: { href: string | { pathname: string } } & Record<string, unknown>) => (
    <a href={typeof href === "string" ? href : href.pathname} {...(rest as object)}>
      {children as never}
    </a>
  ),
}));

import { BlocAvis } from "@/components/reviews/BlocAvis";
import { BLOC_MIN_COUNT } from "@/lib/reviews/config";

const avis = (n: number) => ({
  items: Array.from({ length: n }, (_, i) => ({ id: `avis-${i + 1}` })),
  total: n,
  portee: "demandee" as const,
});

const TITRE = "Ce que disent les clients d'Axion-IA.com";
const CHAPEAU = "Des avis sur les prestations d'Axion-IA.com. Ils ne portent pas sur Camille.";

async function html(props: Partial<Parameters<typeof BlocAvis>[0]> = {}): Promise<string> {
  return renderToStaticMarkup(await BlocAvis({ portee: { genre: "tous" }, ...props }));
}

beforeEach(() => vi.clearAllMocks());

describe("BlocAvis sur la fiche (GAB-7)", () => {
  it("le seuil reste 3", () => {
    expect(BLOC_MIN_COUNT).toBe(3);
  });

  it("moins de 3 avis (la lecture rend un bloc vide) : aucun nœud", async () => {
    vitrine.avisPourBloc.mockResolvedValue({ items: [], total: 2, portee: "demandee" });
    expect(await html({ titre: TITRE, ton: "chaud", chapeau: CHAPEAU })).toBe("");
  });

  it("3 avis : titre et chapeau exacts, liens terracotta foncé, aucun lien bleu", async () => {
    vitrine.avisPourBloc.mockResolvedValue(avis(3));
    const h = await html({ titre: TITRE, ton: "chaud", chapeau: CHAPEAU });
    // La marque est enveloppée dans un span insécable (`marqueInsecable`) : on compare le texte.
    const titreRendu = /<h2[^>]*>(.*?)<\/h2>/.exec(h)?.[1]?.replace(/<[^>]+>/g, "");
    expect(titreRendu).toBe(TITRE.replace(/'/g, "&#x27;"));
    expect(h).toContain(CHAPEAU.replace(/'/g, "&#x27;"));
    expect(h).toContain("text-terracotta-deep");
    expect(h).not.toContain("text-primary");
    expect(h).not.toContain("application/ld+json");
  });

  it("sans `ton` : classes inchangées (text-primary), pas de chapeau", async () => {
    vitrine.avisPourBloc.mockResolvedValue(avis(3));
    const h = await html();
    expect(h).toContain("text-primary");
    expect(h).not.toContain("text-terracotta-deep");
    expect(h).toContain(">Ce que disent nos clients</h2>");
    // le H2 est suivi directement de la liste : aucun paragraphe de chapeau
    expect(h).toContain("</h2><ul");
  });
});
