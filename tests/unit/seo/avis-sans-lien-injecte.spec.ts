// @vitest-environment node
// P-images-9, règle des avis (runbook R40) : un avis est du texte, jamais du HTML. Tant qu'aucun lien
// d'auteur n'est rendu, `rel="ugc nofollow"` est sans objet ; cette garde rougit si cela change.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

function lister(d: string): string[] {
  return readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    if (n === "__tests__") return [];
    return statSync(p).isDirectory() ? lister(p) : /\.tsx$/.test(n) ? [p] : [];
  });
}

const FICHIERS = [...lister("src/components/reviews"), ...lister("src/app/[locale]/avis")];

describe("avis : aucun HTML d'auteur injecté", () => {
  it("lit bien les composants (plancher)", () => {
    expect(FICHIERS.length).toBeGreaterThan(8);
  });

  it("le texte des avis n'est jamais injecté comme HTML hors JSON-LD", () => {
    const fautifs = FICHIERS.filter((f) =>
      /dangerouslySetInnerHTML(?![^\n]*(jsonLd|JSON\.stringify|serialize))/.test(
        readFileSync(f, "utf8"),
      ),
    );
    expect(fautifs).toEqual([]);
  });
});
