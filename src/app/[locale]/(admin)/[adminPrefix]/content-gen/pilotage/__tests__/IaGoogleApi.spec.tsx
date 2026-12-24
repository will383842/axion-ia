import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { construireIaApi } from "@/server/seo-pilotage/lecture-unique/ia-generative-api";
import { IaGoogleApiBloc } from "../_v2/IaGoogleApi";

const MAINTENANT = new Date("2026-12-23T12:00:00Z");

describe("IaGoogleApiBloc (rendu)", () => {
  it("coupe refusée : « indisponible » et pas un zéro ; part et pages citées affichées", () => {
    const h = renderToStaticMarkup(
      <IaGoogleApiBloc
        donnees={construireIaApi(
          {
            calculeLe: "2026-12-23T05:00:00Z",
            debut: "2026-11-26",
            fin: "2026-12-23",
            jours: {
              etat: "ok",
              tronque: false,
              lignes: [
                {
                  jour: "2026-12-22",
                  impressions: 5,
                  clics: 1,
                  totalImpressions: 50,
                  totalClics: 2,
                  recent: true,
                },
              ],
            },
            pages: {
              etat: "ok",
              tronque: false,
              lignes: [{ chemin: "/fr/a", impressions: 5, clics: 1 }],
            },
            requetes: { etat: "indisponible", raison: "Google refuse (400)." },
            requetesFiltrees: 0,
          },
          MAINTENANT,
        )}
      />,
    );
    expect(h).toContain("10 %");
    expect(h).toContain("/fr/a");
    expect(h).toContain("Requêtes : Google refuse (400).");
    expect(h).toContain("<svg");
    expect(h).toContain("récents");
  });
  it("jamais relevé et illisible sont distincts", () => {
    expect(renderToStaticMarkup(<IaGoogleApiBloc donnees={{ etat: "vide" }} />)).toContain(
      "Pas encore de relevé",
    );
    expect(renderToStaticMarkup(<IaGoogleApiBloc donnees={null} />)).toContain("pas un zéro");
  });
});
