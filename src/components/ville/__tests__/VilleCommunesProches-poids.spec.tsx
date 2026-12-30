// H7b (famille ville) : le style des liens des communes est porté une fois par le <ul>,
// pas répété sur chacune des 12 communes (HTML + charge RSC).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  // `LienSimple` (lien serveur) calcule son adresse avec `getPathname`.
  getPathname: ({ href }: { href: string }) => href,
  Link: ({ href, children, ...reste }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...reste}>
      {children}
    </a>
  ),
}));

import { VILLES } from "@/content/villes";
import { VILLES_INDEXEES } from "@/content/villes/villes-indexees";
import { VilleCommunesProches } from "../VilleCommunesProches";

describe("VilleCommunesProches : poids", () => {
  it("aucun lien ni libellé ne répète de classe ; le <ul> porte le style", async () => {
    // Une page non indexée près de Paris : ses voisines à 60 km au plus sont nombreuses (REFONTE-476).
    const ville = VILLES.find((v) => v.departement === "92" && !VILLES_INDEXEES.has(v.slug))!;
    const html = renderToStaticMarkup(await VilleCommunesProches({ ville, isFr: true }));
    const liste = html.slice(html.indexOf("<ul"), html.indexOf("</ul>"));
    expect((liste.match(/<a /g) ?? []).length).toBeGreaterThanOrEqual(5);
    const apresUl = liste.slice(liste.indexOf(">") + 1);
    expect(apresUl).not.toContain("class=");
    expect(apresUl).not.toContain("style=");
    expect(liste).toContain("[&amp;_a]:rounded-lg");
    expect(liste).toContain("data-cta-tracking=");
  });
});
