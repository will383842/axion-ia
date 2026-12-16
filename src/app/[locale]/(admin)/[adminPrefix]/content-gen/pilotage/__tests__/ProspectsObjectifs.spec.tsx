import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { construireProspectsObjectifs } from "@/server/seo-pilotage/lecture-unique/prospects-objectifs";
import { ProspectsObjectifsBloc, etiquettesJours } from "../_v2/ProspectsObjectifs";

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
    expect(h).toContain("éteint ou n&#x27;a pas encore tourné");
    expect(h).not.toContain("<svg");
  });
  it("aucun nom de variable d'environnement dans le texte visible, quel que soit le motif", () => {
    for (const raison of [
      "plausible_non_configure",
      "objectifs_non_configures",
      "objectifs_non_releves",
      "instantane_absent",
      "plausible_injoignable",
    ] as const) {
      const h = renderToStaticMarkup(
        <ProspectsObjectifsBloc donnees={{ etat: "indisponible", raison } as never} />,
      );
      expect(h).not.toMatch(/[A-Z]{3,}_[A-Z_]{3,}/);
    }
  });
  it("les étiquettes de la courbe sont des dates, le dernier point est le jour du relevé", () => {
    const e = etiquettesJours(28, "2026-12-08T04:00:00.000Z");
    expect(e).toHaveLength(28);
    expect(e[27]).toBe("08/12");
    expect(e[26]).toBe("07/12");
    expect(e[0]).toBe("11/11");
    expect(etiquettesJours(3, null)).toEqual(["J-2", "J-1", "J-0"]);
  });
  it("les mots bannis de l'interface n'y sont pas", () => {
    const h = renderToStaticMarkup(<ProspectsObjectifsBloc donnees={donnees} />);
    for (const mot of ["GSC", "HCU", "GEO", "Analytics"]) expect(h).not.toContain(mot);
  });
});
