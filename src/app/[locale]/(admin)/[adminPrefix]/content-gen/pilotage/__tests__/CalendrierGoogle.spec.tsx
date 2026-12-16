import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CalendrierGoogle } from "@/server/seo-pilotage/lecture-unique/calendrier-google";
import { CalendrierGoogleBloc, reperesDeCalendrier } from "../_v2/CalendrierGoogle";

const jours = Array.from({ length: 14 }, (_, i) => `2026-03-${String(i + 1).padStart(2, "0")}`);
const calendrier: CalendrierGoogle = {
  jours,
  clics: jours.map((_, i) => (i < 7 ? 10 : 4)),
  evenements: [
    { genre: "google", debut: "2026-02-20", fin: "2026-03-09", libelle: "Mise à jour de test" },
    { genre: "site", debut: "2026-03-12", fin: "2026-03-12", libelle: "Mise en ligne du site" },
  ],
  baisses: [
    {
      debut: "2026-03-08",
      fin: "2026-03-14",
      avant: 70,
      apres: 28,
      variationPct: -60,
      causes: [],
      phrase: "Du 08/03 au 14/03, les clics ont baissé de 60 %.",
    },
  ],
  listeVerifieeLe: "2026-12-08",
  incomplet: false,
};

describe("CalendrierGoogleBloc", () => {
  it("recadre les bornes hors fenêtre sur la courbe", () => {
    const r = reperesDeCalendrier(calendrier);
    expect(r[0]).toMatchObject({ debut: 0, fin: 8, genre: "google" });
    expect(r[1]).toMatchObject({ debut: 11, fin: 11, genre: "site" });
  });

  it("superpose les repères à la courbe et écrit la ligne de baisse", () => {
    const h = renderToStaticMarkup(<CalendrierGoogleBloc donnees={calendrier} />);
    expect(h).toContain("Mise à jour de test");
    expect(h).toContain("Mise en ligne du site");
    expect(h).toContain("Baisse sans cause connue");
    expect(h).toContain("relue le");
  });

  it("une baisse qui croise une mise à jour de Google le dit ; un simple événement du site ne « l'explique » pas", () => {
    const site = { genre: "site" as const, debut: "2026-12-01", fin: "2026-12-01", libelle: "x" };
    const h = renderToStaticMarkup(
      <CalendrierGoogleBloc
        donnees={{
          ...calendrier,
          baisses: [{ ...calendrier.baisses[0]!, causes: [site] }],
        }}
      />,
    );
    expect(h).toContain("Baisse avec événement voisin");
    expect(h).not.toContain("Baisse expliquée");
  });

  it("une baisse avec cause s'intitule « Baisse qui coïncide avec une mise à jour de Google »", () => {
    const h = renderToStaticMarkup(
      <CalendrierGoogleBloc
        donnees={{
          ...calendrier,
          baisses: [{ ...calendrier.baisses[0]!, causes: [calendrier.evenements[0]!] }],
        }}
      />,
    );
    expect(h).toContain("coïncide avec une mise à jour de Google");
  });

  it("source illisible : « indisponible », pas un zéro", () => {
    const h = renderToStaticMarkup(<CalendrierGoogleBloc donnees={null} />);
    expect(h).toContain("indisponible");
  });

  it("repères incomplets : l'avertit", () => {
    const h = renderToStaticMarkup(
      <CalendrierGoogleBloc donnees={{ ...calendrier, incomplet: true }} />,
    );
    expect(h).toContain("n&#x27;a pas pu être lue");
  });
});
