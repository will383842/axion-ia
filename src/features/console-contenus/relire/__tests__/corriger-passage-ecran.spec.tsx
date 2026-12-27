import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/content-gen/publication/corriger-passage", () => ({
  ENDROITS: { corps: "Texte de l'article", title: "Titre" },
}));

import { CorrigerPassage } from "../CorrigerPassage";

describe("CorrigerPassage", () => {
  it("demande le passage et son remplacement, avec l'empreinte du texte affiché", () => {
    const html = renderToStaticMarkup(
      <CorrigerPassage action={async () => null} empreinte="abc" />,
    );
    expect(html).toContain("Corriger un passage");
    expect(html).toContain('name="ancien"');
    expect(html).toContain('name="nouveau"');
    expect(html).toContain('name="endroit"');
    expect(html).toContain('name="toutes"');
    expect(html).toContain('name="retirerCaches"');
    expect(html).toContain('value="abc"');
  });
});
