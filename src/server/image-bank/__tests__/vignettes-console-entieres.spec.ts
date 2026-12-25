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

  it("pose un damier neutre derrière l'image : un logo blanc comme un logo foncé se voit", () => {
    const bloc = regle(".admin-image-thumb img");
    expect(bloc).toContain("repeating-conic-gradient(");
    expect(bloc).toContain("var(--color-admin-border-strong)");
    expect(bloc).toContain("var(--color-admin-fg-disabled)");
  });

  it("réserve la place de l'image avant son arrivée (aucun décalage)", () => {
    expect(regle(".admin-image-thumb")).toContain("aspect-ratio: 4 / 3;");
    expect(regle(".admin-image-thumb img")).toContain("position: absolute;");
  });
});
