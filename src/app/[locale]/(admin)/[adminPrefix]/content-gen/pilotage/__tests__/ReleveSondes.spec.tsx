/** Lot C : une donnée absente s'écrit « pas encore mesuré », jamais 0. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PageSpeedBureau, RedirectionsEtRendu } from "../_v2/ReleveSondes";

describe("relevés des sondes à l'écran", () => {
  it("rien de relevé : « pas encore mesuré », aucun zéro", () => {
    for (const html of [
      renderToStaticMarkup(<RedirectionsEtRendu releve={null} />),
      renderToStaticMarkup(<PageSpeedBureau releve={null} />),
    ]) {
      expect(html).toContain("Pas encore mesuré");
      expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(/\b0\b/);
    }
  });
  it("métrique bureau absente : dite, pas inventée", () => {
    const html = renderToStaticMarkup(
      <PageSpeedBureau
        releve={{ leJour: "2026-12-21", pages: [{ url: "/fr", lcp: 1200, tbt: null, cls: null }] }}
      />,
    );
    expect(html).toContain("1,2 s");
    expect(html).toContain("pas encore mesuré");
  });
});
