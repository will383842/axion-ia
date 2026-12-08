import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { construireProspectsObjectifs } from "@/server/seo-pilotage/lecture-unique/prospects-objectifs";
import { ProspectsObjectifsBloc } from "../_v2/ProspectsObjectifs";

const MAINTENANT = new Date("2026-12-08T10:00:00.000Z");
const donnees = construireProspectsObjectifs(
  {
    calculeLe: "2026-12-08T04:00:00.000Z",
    objectifs28j: {
      statut: "ok",
      objectifs: ["Rendez-vous"],
      lignes: [
        {
          page: "/fr/tarifs",
          objectif: "Rendez-vous",
          google: 3,
          bing: 0,
          ia: 1,
          direct: 0,
          autres: 0,
          conversions: 4,
        },
      ],
      jours: [{ jour: "2026-12-01", objectif: "Rendez-vous", conversions: 4 }],
      tronque: false,
    },
  },
  MAINTENANT,
);

describe("ProspectsObjectifsBloc (rendu)", () => {
  it("montre l'objectif, la page d'arrivée, la courbe SVG serveur et la date de mise à jour", () => {
    const h = renderToStaticMarkup(<ProspectsObjectifsBloc donnees={donnees} />);
    expect(h).toContain("Rendez-vous");
    expect(h).toContain("/fr/tarifs");
    expect(h).toContain("<svg");
    expect(h).toContain("Mis à jour le");
    expect(h).toContain("En règle");
    expect(h).not.toContain("<script");
  });
  it("illisible → « Indisponible », jamais zéro", () => {
    const h = renderToStaticMarkup(<ProspectsObjectifsBloc donnees={null} />);
    expect(h).toContain("Ce n&#x27;est pas un zéro");
  });
  it("éteint ou non configuré → motif lisible, pas de chiffre", () => {
    const h = renderToStaticMarkup(
      <ProspectsObjectifsBloc
        donnees={{ etat: "indisponible", raison: "objectifs_non_releves" }}
      />,
    );
    expect(h).toContain("PROSPECTS_OBJECTIFS_ENABLED");
    expect(h).not.toContain("<svg");
  });
  it("les mots bannis de l'interface n'y sont pas", () => {
    const h = renderToStaticMarkup(<ProspectsObjectifsBloc donnees={donnees} />);
    for (const mot of ["GSC", "HCU", "GEO", "Analytics"]) expect(h).not.toContain(mot);
  });
});
