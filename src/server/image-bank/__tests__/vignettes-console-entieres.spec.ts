import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const css = readFileSync(path.join(process.cwd(), "src/app/admin.css"), "utf8");

function regle(selecteur: string): string {
  const debut = css.indexOf(`\n${selecteur} {`);
  expect(debut, `règle absente : ${selecteur}`).toBeGreaterThan(-1);
  return css.slice(debut, css.indexOf("}", debut));
}

describe("console, banque d'images : les vignettes montrent l'image entière", () => {
  it("ne rogne pas l'image", () => {
    expect(regle(".admin-image-thumb img")).toContain("object-fit: contain;");
  });

  it("ne pose aucun aperçu flou derrière l'image (liseré, noir sous les logos transparents)", () => {
    const composant = readFileSync(
      path.join(process.cwd(), "src/components/admin/image-bank/AdminImageThumb.tsx"),
      "utf8",
    );
    expect(composant).not.toContain("backgroundImage");
  });
});
