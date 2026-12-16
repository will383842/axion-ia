import { describe, expect, it } from "vitest";
import { appendSourcesSection } from "../article-quality";
import { evaluerB11 } from "../../porte-qualite/criteres/completude";
import { REGLAGES_PAR_DEFAUT } from "../../porte-qualite/reglages";
import { contenuValide, contexteValide, corpsValide } from "../../porte-qualite/__tests__/fixtures";

describe("porte B11 : article type à 8 H2 + section Sources", () => {
  const corps = appendSourcesSection(corpsValide({ h2: 8, motsParSection: 110 }), [
    { url: "https://www.insee.fr/a", title: "Insee" },
    { url: "https://www.economie.gouv.fr/b", title: "DGE" },
  ]);
  it("passe : le H2 « Sources » n'est pas compté (9 titres H2, 8 comptés)", () => {
    expect((corps.match(/<h2[\s>]/g) ?? []).length).toBe(9);
    const r = evaluerB11(
      contenuValide({ corpsHtml: corps }),
      contexteValide(),
      REGLAGES_PAR_DEFAUT,
    );
    expect(r.raison).toBeNull();
    expect(r.statut).toBe("ok");
  });
  it("refuse toujours 9 vrais H2 hors Sources", () => {
    const c = appendSourcesSection(corpsValide({ h2: 9, motsParSection: 100 }), [
      { url: "https://www.insee.fr/a", title: "Insee" },
    ]);
    const r = evaluerB11(contenuValide({ corpsHtml: c }), contexteValide(), REGLAGES_PAR_DEFAUT);
    expect(r.statut).toBe("echec");
  });
  it("un « Sources » qui n'est pas le dernier H2 compte (8 vrais H2 + Sources au milieu + Sources final)", () => {
    const base = corpsValide({ h2: 8, motsParSection: 110 });
    const milieu = base.replace("<h2", "<h2>Sources</h2><p>Liste.</p><h2");
    const c = appendSourcesSection(milieu, [{ url: "https://www.insee.fr/a", title: "Insee" }]);
    const r = evaluerB11(contenuValide({ corpsHtml: c }), contexteValide(), REGLAGES_PAR_DEFAUT);
    expect(r.statut).toBe("echec");
  });
});
