import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { construirePagesTemoins } from "@/server/seo-pilotage/lecture-unique/pages-temoins";
import { comparer } from "@/server/seo-pilotage/pages-temoins";
import type { PageTemoin } from "@/server/seo-pilotage/pages-temoins";
import { PagesTemoinsBloc } from "../_v2/PagesTemoins";

const MAINTENANT = new Date("2026-12-08T12:20:00.000Z");
const p: PageTemoin = { s: 200, t: "T", c: "/fr/a", n: false, j: ["Organization"] };
function donnees(nbCasse: number, alerte: boolean, verifieLe = "2026-12-08T12:10:00.000Z") {
  const avant: Record<string, PageTemoin> = {};
  const apres: Record<string, PageTemoin> = {};
  for (let i = 0; i < 5; i++) {
    avant[`/fr/p${i}`] = p;
    apres[`/fr/p${i}`] = i < nbCasse ? { ...p, n: true } : p;
  }
  return construirePagesTemoins(
    {
      sha: "bbbbbbb2cccc",
      releveLe: "2026-12-08T12:00:00.000Z",
      pages: apres,
      dernier: { precedentSha: "aaaaaaa1dddd", comparaison: comparer(avant, apres), alerte },
    },
    { verifieLe },
    MAINTENANT,
  );
}

describe("PagesTemoinsBloc (rendu)", () => {
  it("aucune régression : « En règle », version et nombre de pages", () => {
    const h = renderToStaticMarkup(<PagesTemoinsBloc donnees={donnees(0, false)} />);
    expect(h).toContain("En règle");
    expect(h).toContain("bbbbbbb2");
    expect(h).toContain("5 pages relevées");
  });
  it("au-dessus du seuil : carré rouge et exemples en clair ; sous le seuil : triangle, pas de carré", () => {
    const grave = renderToStaticMarkup(<PagesTemoinsBloc donnees={donnees(4, true)} />);
    expect(grave).toContain("4 pages en régression");
    expect(grave).toContain('data-forme="carre"');
    expect(grave).toContain("/fr/p0");
    expect(grave).toContain("bloquée pour les moteurs");
    const leger = renderToStaticMarkup(<PagesTemoinsBloc donnees={donnees(1, false)} />);
    expect(leger).toContain("sous le seuil d&#x27;alerte");
    expect(leger).not.toContain('data-forme="carre"');
  });
  it("vérification arrêtée : « Périmé », jamais « En règle »", () => {
    const h = renderToStaticMarkup(
      <PagesTemoinsBloc donnees={donnees(0, false, "2026-12-07T01:00:00.000Z")} />,
    );
    expect(h).toContain("Périmé");
    expect(h).not.toContain("En règle");
  });
  it("rien relevé : « Pas encore de relevé » ; illisible : « Indisponible », jamais zéro", () => {
    expect(renderToStaticMarkup(<PagesTemoinsBloc donnees={{ etat: "vide" }} />)).toContain(
      "Pas encore de relevé",
    );
    expect(renderToStaticMarkup(<PagesTemoinsBloc donnees={null} />)).toContain(
      "Ce n&#x27;est pas un zéro",
    );
  });
  it("mots bannis absents ; aucun script", () => {
    const h = renderToStaticMarkup(<PagesTemoinsBloc donnees={donnees(4, true)} />);
    for (const mot of ["GSC", "HCU", "GEO", "Analytics", "<script"]) expect(h).not.toContain(mot);
  });
});
