import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const EQUIPE = join(RACINE, "src/app/[locale]/equipe");

function lignes(f: string): string[] {
  return readFileSync(join(EQUIPE, f), "utf8").split("\n");
}

function tous(dossier: string): string[] {
  return readdirSync(dossier).flatMap((n) => {
    const c = join(dossier, n);
    return statSync(c).isDirectory() ? tous(c) : [c];
  });
}

describe("décision du 20/12 : jamais de 404 sous /fr/equipe/<slug>", () => {
  it.each(["[slug]/page.tsx", "[slug]/contact/page.tsx", "[slug]/apercu/page.tsx"])(
    "%s : tout notFound() est sur une ligne qui teste la locale",
    (f) => {
      const appels = lignes(f).filter((l) => /\bnotFound\(\)/.test(l));
      expect(appels.length).toBeGreaterThan(0);
      for (const l of appels) expect(l).toMatch(/locale/);
    },
  );

  it("la sous-page de contact ne porte jamais de redirection permanente", () => {
    expect(readFileSync(join(EQUIPE, "[slug]/contact/page.tsx"), "utf8")).not.toContain(
      "permanentRedirect",
    );
  });

  it("aucun not-found.tsx sous equipe", () => {
    expect(tous(EQUIPE).filter((f) => /not-found\.tsx$/.test(f))).toEqual([]);
    expect(existsSync(join(EQUIPE, "[slug]/not-found.tsx"))).toBe(false);
  });

  it("aucun loading.tsx sous equipe (la redirection doit partir en en-tête HTTP)", () => {
    expect(tous(EQUIPE).filter((f) => /loading\.tsx$/.test(f))).toEqual([]);
  });

  it("aucun .delete( dans les fichiers du renvoi", () => {
    for (const f of ["src/lib/equipe/repli-fiche-regles.ts", "src/lib/equipe/repli-fiche.ts"])
      expect(readFileSync(join(RACINE, f), "utf8")).not.toMatch(/\.delete\(|\.deleteMany\(/);
  });
});
