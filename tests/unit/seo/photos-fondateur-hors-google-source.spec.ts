import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { describe, expect, it } from "vitest";

const SOURCE = "/images/:fichier(axion-ia-williams-jullin-.*)";
const correspond = (chemin: string) => getPathMatch(SOURCE, { strict: true })(chemin) !== false;

describe("règle d'en-tête de public/images/axion-ia-williams-jullin-*", () => {
  it("couvre les 3 formats et leurs miniatures des photos du fondateur", () => {
    for (const f of [
      "axion-ia-williams-jullin-reunion-dirigeant.webp",
      "axion-ia-williams-jullin-reunion-dirigeant.avif",
      "axion-ia-williams-jullin-reunion-dirigeant-thumb.webp",
    ]) {
      expect(correspond(`/images/${f}`), f).toBe(true);
    }
  });

  it("ne couvre ni le portrait de la fiche équipe ni les autres images", () => {
    expect(
      correspond("/images/axion-ia-fondateur-williams-jullin-portrait-professionnel.jpg"),
    ).toBe(false);
    expect(correspond("/images/axion-ia-audit-ia-methode.webp")).toBe(false);
  });
});
