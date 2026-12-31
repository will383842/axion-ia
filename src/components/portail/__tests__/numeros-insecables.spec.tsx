import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { numerosInsecables } from "../numeros-insecables";

describe("numéro de pièce jamais coupé en fin de ligne", () => {
  it("chaque numéro est gardé sur une ligne, le texte reste le même", () => {
    const html = renderToStaticMarkup(
      <p>{numerosInsecables("Devis AXI-DEV-2026-014, pièce AXI-DOC-2026-009.")}</p>,
    );
    expect(html).toBe(
      '<p>Devis <span class="whitespace-nowrap">AXI-DEV-2026-014</span>, pièce <span class="whitespace-nowrap">AXI-DOC-2026-009</span>.</p>',
    );
  });

  it("sans numéro : la chaîne telle quelle", () => {
    expect(numerosInsecables("Ce lien a expiré.")).toBe("Ce lien a expiré.");
  });
});
