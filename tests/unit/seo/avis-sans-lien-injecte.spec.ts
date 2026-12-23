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

// Lien JSX : un `href={…}` qui reprend une donnée saisie par l'auteur de l'avis.
const aUnLienDAuteur = (source: string): boolean =>
  [...source.matchAll(/\bhref=\{([^}]*)\}/g)].some((m) =>
    /author|auteur|website|linkedin|siteweb|\.url\b/i.test(m[1]!),
  );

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

  it("aucun lien JSX dont l'adresse vient de l'auteur d'un avis", () => {
    expect(FICHIERS.filter((f) => aUnLienDAuteur(readFileSync(f, "utf8")))).toEqual([]);
  });

  it("le détecteur voit un lien d'auteur et laisse passer les liens du site", () => {
    expect(aUnLienDAuteur("<a href={review.authorUrl}>x</a>")).toBe(true);
    expect(aUnLienDAuteur('<Link\n  className="x"\n  href={avis.siteAuteur as never}\n>')).toBe(
      true,
    );
    expect(aUnLienDAuteur("<a href={`https://${r.website}`}>")).toBe(true);
    expect(aUnLienDAuteur("<a onClick={() => f()} href={r.linkedinUrl}>")).toBe(true);
    expect(aUnLienDAuteur('<Link href="/avis/charte">')).toBe(false);
    expect(aUnLienDAuteur("<Link href={detailHref}>")).toBe(false);
  });
});
