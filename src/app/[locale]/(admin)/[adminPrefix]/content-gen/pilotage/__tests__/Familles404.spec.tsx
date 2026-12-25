import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Familles404Vue } from "../_v2/Familles404";
import { lireFamilles404 } from "@/server/seo-pilotage/familles-404";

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

describe("Familles404Vue : dates illisibles", () => {
  it.each(["", "pas une date"])(
    "relevé en base daté « %s » : « jour inconnu », le reste s'affiche",
    async (mesureLe) => {
      // Le lecteur réel rend la date du relevé telle qu'elle est en base.
      const donnees = await lireFamilles404(
        {
          seoUrlConnue: { findFirst: async () => null },
          contentGenConfig: {
            findUnique: async () => ({
              value: { mesureLe, dossiers: [{ dossier: "/fr/blog", c404: 3, passages: 9 }] },
            }),
          },
        } as never,
        "",
      );
      const h = renderToStaticMarkup(<Familles404Vue donnees={donnees} />);
      expect(h).toMatch(/mesure du(<!-- -->)? jour inconnu/);
      expect(h).toContain("/fr/blog : 3 sur 9 passage(s)");
    },
  );
});
