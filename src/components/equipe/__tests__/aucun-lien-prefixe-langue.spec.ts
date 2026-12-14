/**
 * Garde contre la récidive « /fr/fr/… » (404) : le `Link` de next-intl ajoute déjà la langue.
 * Aucun `<Link` de src/components/equipe/** ne reçoit une adresse écrite avec `/fr` ou `/${locale}`.
 * Une adresse déjà préfixée passe par une balise `<a>` (voir `LienHub`).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "src/components/equipe");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((nom) => {
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) return nom === "__tests__" ? [] : sources(chemin);
    return /\.tsx$/.test(nom) ? [chemin] : [];
  });
}

describe("src/components/equipe : pas de <Link> vers une adresse préfixée de la langue", () => {
  it("la garde lit des fichiers", () => {
    expect(sources(RACINE).length).toBeGreaterThan(5);
  });

  it.each(sources(RACINE))("%s", (fichier) => {
    const src = readFileSync(fichier, "utf8");
    const balises = [...src.matchAll(/<Link\b[^>]*?>/gs)].map((m) => m[0]);
    const fautives = balises.filter((b) =>
      /href=(?:\{\s*)?(?:"|'|`)\/(?:fr\b|\$\{\s*(?:locale|lang)\b)/.test(b),
    );
    expect(fautives).toEqual([]);
  });
});
