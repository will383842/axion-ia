// L'habillage du contenu : éteint, le HTML d'avant ; allumé, la marque du style choisi.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CorpsB } from "../../_communs/CorpsB";

describe("CorpsB", () => {
  it("éteint : les enfants tels quels, même hors du cadre", () => {
    for (const seul of [false, true])
      expect(
        renderToStaticMarkup(
          <CorpsB v10={false} seul={seul}>
            <p>a</p>
          </CorpsB>,
        ),
      ).toBe("<p>a</p>");
  });

  it("allumé : la marque, et le cadre seulement hors du cadre", () => {
    const rendre = (seul: boolean) =>
      renderToStaticMarkup(
        <CorpsB v10 seul={seul}>
          a
        </CorpsB>,
      );
    expect(rendre(false)).toBe('<div data-page-b="">a</div>');
    expect(rendre(true)).toBe('<div data-cadre-v10=""><div data-page-b="">a</div></div>');
  });
});
