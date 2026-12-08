import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { EstimationRequeteProspect } from "@/server/seo-pilotage/lecture-unique/requete-prospect";
import { RequeteProspect } from "../_v2/RequeteProspect";

const base: EstimationRequeteProspect = {
  estime: true,
  jours: 90,
  demandesAttribuees: 8,
  lignes: [{ requete: "formation ia", clics: 30, prospectsEstimes: 6, estime: true }],
  sousSeuil: "moins de 3",
  vide: false,
};

describe("RequeteProspect", () => {
  it("marque chaque chiffre « estimé » et ne dit jamais qu'une personne est reconnue", () => {
    const h = renderToStaticMarkup(<RequeteProspect donnees={base} />);
    expect(h).toContain("Prospects (estimé)");
    expect(h).toContain("formation ia");
    expect(h).toContain("≈ 6");
    expect((h.match(/estimé/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(h).toContain("Sous 3, le chiffre n&#x27;est pas montré");
    expect(h).toContain("moins de 3");
  });

  it("sans demande attribuée : état vide explicite", () => {
    const h = renderToStaticMarkup(
      <RequeteProspect
        donnees={{ ...base, lignes: [], vide: true, demandesAttribuees: "moins de 3" }}
      />,
    );
    expect(h).toContain("Pas encore d&#x27;estimation");
  });

  it("illisible : « indisponible », pas un zéro", () => {
    expect(renderToStaticMarkup(<RequeteProspect donnees={null} />)).toContain("indisponible");
  });
});
