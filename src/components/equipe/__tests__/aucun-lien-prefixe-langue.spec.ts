/**
 * Garde contre la récidive « /fr/fr/… » (404) : le `Link` de next-intl ajoute déjà la langue.
 * Aucun `<Link` de src/components/equipe/** ne reçoit une adresse écrite avec `/fr` ou `/${locale}`.
 * Une adresse déjà préfixée passe par une balise `<a>` (voir `LienHub`).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "src/components/equipe");

/**
 * `href="/fr…"`, `href='/en/…'`, `href={"/fr"}`, ``href={`/${locale}/…`}`` (locale, lang, params.locale) et
 * l'objet `href={{ pathname: "/fr/…" }}`. `/frais` n'est pas une langue.
 */
const PREFIXE_DANS_HREF =
  /href=\{?\s*\{?\s*(?:pathname:\s*)?(?:"|'|`)\/(?:(?:fr|en)(?![\w-])|\$\{\s*(?:params\.)?(?:locale|lang)\b)/;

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

  it("le motif reconnaît chaque forme fautive et laisse passer les adresses sans langue", () => {
    for (const mauvais of [
      '<Link href="/fr/equipe">',
      "<Link href='/en/team'>",
      '<Link href={"/fr"}>',
      '<Link className="x" href={`/${locale}/equipe`}>',
      "<Link href={`/${params.locale}/equipe`}>",
      '<Link href={{ pathname: "/fr/equipe" }}>',
      '<Link href="/fr?a=1">',
    ]) {
      expect(PREFIXE_DANS_HREF.test(mauvais), mauvais).toBe(true);
    }
    for (const bon of [
      '<Link href="/equipe">',
      '<Link href="/frais">',
      "<Link href={href as never}>",
    ]) {
      expect(PREFIXE_DANS_HREF.test(bon), bon).toBe(false);
    }
  });

  it.each(sources(RACINE))("%s", (fichier) => {
    const src = readFileSync(fichier, "utf8");
    const balises = [...src.matchAll(/<Link\b(?:=>|[^>])*>/g)].map((m) => m[0]);
    const fautives = balises.filter((b) => PREFIXE_DANS_HREF.test(b));
    expect(fautives).toEqual([]);
  });
});
