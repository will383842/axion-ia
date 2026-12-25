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

  it("cadre le fond flou de chargement comme l'image", () => {
    const cadre = regle(".admin-image-thumb");
    expect(cadre).toContain("background-size: contain;");
    expect(cadre).toContain("background-repeat: no-repeat;");
  });
});
