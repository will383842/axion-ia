// Corrections E, point 3 (I9) : les onglets sur une ligne qui glisse au téléphone.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { OngletsSoulignes } from "../blocs/OngletsSoulignes";

describe("onglets au téléphone", () => {
  const h = renderToStaticMarkup(
    <OngletsSoulignes
      etiquette="S"
      onglets={[
        { href: "/a", libelle: "Un" },
        { href: "/b", libelle: "Deux", actif: true },
      ]}
    />,
  );

  it("une ligne qui glisse sous 768 px seulement, sans JavaScript ; rien à l'ordinateur", () => {
    expect(h).toContain("min-[240px]:max-[767px]:flex-nowrap");
    expect(h).toContain("min-[240px]:max-[767px]:overflow-x-auto");
    expect(h).toContain("min-[240px]:max-[767px]:shrink-0");
    expect(h).not.toMatch(/<script/);
  });

  it("la ligne n'élargit pas la page (parcours 24 : « Mes documents » et « Aide » débordaient)", () => {
    expect(h).toMatch(/<nav[^>]*class="[^"]*max-\[767px\]:\[contain:inline-size\]/);
  });

  it("l'onglet actif est marqué et amené à l'écran à l'arrivée", () => {
    expect(h.match(/data-actif=""/g)).toHaveLength(1);
    expect(h).toMatch(/<li[^>]*data-actif=""[^>]*><a[^>]*aria-current="page"[^>]*>Deux/);
    expect(h).toContain("[scroll-initial-target:nearest]");
    // Navigateur sans `scroll-initial-target` : l'actif passe en tête, au téléphone seulement.
    expect(h).toContain("not-supports-[scroll-initial-target:nearest]:-order-1");
    expect(h.match(/-order-1/g)).toHaveLength(1);
  });
});
