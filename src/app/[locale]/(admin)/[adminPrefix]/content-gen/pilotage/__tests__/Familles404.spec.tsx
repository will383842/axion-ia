import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Familles404Vue } from "../_v2/Familles404";

describe("Familles404Vue", () => {
  it("affiche les familles, gabarits et comptes", () => {
    const h = renderToStaticMarkup(
      <Familles404Vue
        donnees={{
          etat: "ok",
          exportLe: "2026-12-20",
          total: 4,
          tronque: false,
          groupes: [
            {
              famille: "au_plan",
              gabarit: "/fr/blog/*",
              prefixe: "/fr/blog",
              nombre: 4,
              exemples: ["/fr/blog/a"],
            },
          ],
          googlebot: null,
        }}
      />,
    );
    expect(h).toContain("/fr/blog/*");
    expect(h).toContain("/fr/blog/a");
    expect(h).toContain("20 décembre 2026");
  });
  it("sans export : le dit ; illisible : « indisponible »", () => {
    const vide = {
      etat: "ok",
      exportLe: null,
      total: 0,
      tronque: false,
      groupes: [],
      googlebot: null,
    } as const;
    expect(renderToStaticMarkup(<Familles404Vue donnees={vide} />)).toContain("Aucun export");
    expect(renderToStaticMarkup(<Familles404Vue donnees={{ etat: "indisponible" }} />)).toContain(
      "indisponible",
    );
  });
});
