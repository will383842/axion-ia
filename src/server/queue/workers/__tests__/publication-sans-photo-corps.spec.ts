import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// F122 (19/12/2026) : décision de la direction, elle remplace la règle v3.4 « fin des photos
// Unsplash » (audit G1). Le worker de publication rebranche `injectBodyImages` : 2 photos au plus,
// jamais celle de l'en-tête, même interrupteur que l'en-tête, jamais bloquant, jamais sur le
// rafraîchissement d'un article existant. (Nom du fichier conservé : il verrouillait l'ancienne règle.)
describe("F122 : le worker de publication illustre le corps des NOUVEAUX articles", () => {
  const src = readFileSync(
    join(process.cwd(), "src/server/queue/workers/content-publish-worker.ts"),
    "utf8",
  );
  const appel = src.slice(src.indexOf("const bodyHtmlWithImages"));

  it("importe et appelle injectBodyImages", () => {
    expect(src).toMatch(/import \{ injectBodyImages \} from/);
    expect(src).toMatch(/injectBodyImages\s*\(\s*bodyHtml/);
  });
  it("2 photos au plus, jamais celle de l'en-tête", () => {
    expect(appel.slice(0, 700)).toMatch(/maxImages:\s*2/);
    expect(appel.slice(0, 700)).toMatch(/heroImageUrl:\s*heroImageFilePath/);
  });
  it("même interrupteur que l'en-tête, et pas de photo sur un rafraîchissement", () => {
    expect(appel.slice(0, 300)).toMatch(/heroPhotosActif\(\)\s*&&\s*!refreshArticleId/);
  });
  it("jamais bloquant : une erreur laisse le corps inchangé", () => {
    expect(appel.slice(0, 700)).toMatch(/\.catch\(\(\)\s*=>\s*bodyHtml\)/);
  });
  it("les photos sont injectées sur la chaîne persistée, avant les liens internes profonds", () => {
    const i = src.indexOf("await injectBodyImages(");
    const j = src.indexOf("await injectDeepArticleLinks(bodyHtmlWithImages");
    expect(i).toBeGreaterThan(0);
    expect(j).toBeGreaterThan(i);
    // La détection des liens et citations lit `bodyHtml` brut : les crédits Unsplash n'y comptent pas.
    expect(src).toMatch(/detectHallucinations\(bodyHtml\)/);
    expect(src).not.toMatch(/detectHallucinations\(bodyHtmlWithImages\)/);
  });
  it("le contrôle SEO avant publication est branché sans drapeau (audit § 6)", () => {
    expect(src).toMatch(/appliquerSeoAvantPublication\(\{/);
    const i = src.indexOf("appliquerSeoAvantPublication({");
    expect(src.slice(Math.max(0, i - 200), i)).not.toMatch(/process\.env|Actif\(/);
  });
  it("l'ancien optimiseur d'images (code mort, audit P15) n'existe plus", () => {
    expect(() =>
      readFileSync(join(process.cwd(), "src/server/content-gen/images/image-optimizer.ts")),
    ).toThrow();
  });
});
