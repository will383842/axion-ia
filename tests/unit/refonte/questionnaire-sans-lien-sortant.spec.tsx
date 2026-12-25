/**
 * Le questionnaire client (adresse à jeton) ne doit offrir aucun lien vers le site : le jeton partirait dans
 * `document.referrer`. Seul `mailto:` est permis, comme l'ancienne coquille.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: vi.fn(async () => true),
  avecApercu: (_id: string, m: unknown) => m,
}));

import { Coquille2027, EcranDeFin2027 } from "@/app/questionnaire/[id]/[jeton]/_v2027/Coquille2027";

function hrefs(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)].map((m) => m[1] ?? "");
}

describe("questionnaire client v2027 : aucun lien sortant", () => {
  const rendus = {
    coquille: renderToStaticMarkup(<Coquille2027>contenu</Coquille2027>),
    merci: renderToStaticMarkup(<EcranDeFin2027 variante="merci" />),
    deja: renderToStaticMarkup(<EcranDeFin2027 variante="deja" />),
    invalide: renderToStaticMarkup(<EcranDeFin2027 variante="invalide" />),
  };
  for (const [nom, html] of Object.entries(rendus)) {
    it(`${nom} : uniquement des mailto:`, () => {
      const liens = hrefs(html).filter((h) => !h.startsWith("mailto:"));
      expect(liens).toEqual([]);
      expect(html).not.toContain("/fr/");
    });
  }
  it("le pied propose bien un mailto:", () => {
    expect(hrefs(rendus.coquille).some((h) => h.startsWith("mailto:"))).toBe(true);
  });
});
