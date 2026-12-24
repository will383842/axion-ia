// @vitest-environment node
/**
 * `/fr/blog?page=2` → `/fr/blog/page/2` SANS recopier `?page=2` (constat 07/12/2026 : 308 vers `/fr/blog/page/2?page=2`),
 * et `?page=10` à `?page=19` redirigées aussi (l'ancienne règle `[2-9]\d*` les ratait).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { cibleRedirectionPaginationBlog as cible } from "@/lib/blog/redirection-pagination";
import { reglesDuSite } from "../refonte/outils/liens";

const q = (s: string) => new URLSearchParams(s);
const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("cibleRedirectionPaginationBlog", () => {
  it("ne recopie jamais le paramètre page", () => {
    expect(cible("/fr/blog", q("page=2"))).toBe("/fr/blog/page/2");
    expect(cible("/fr/blog/", q("page=7"))).toBe("/fr/blog/page/7");
  });
  it("accepte 10 à 19, 100 et plus (la classe [2-9] portait sur le premier chiffre)", () => {
    for (const n of ["10", "11", "19", "100", "137"]) {
      expect(cible("/fr/blog", q(`page=${n}`))).toBe(`/fr/blog/page/${n}`);
    }
  });
  it("conserve les autres paramètres, retire seulement page", () => {
    expect(cible("/fr/blog", q("utm_source=x&page=3&a=b"))).toBe(
      "/fr/blog/page/3?utm_source=x&a=b",
    );
  });
  it("rien pour page=1, 0, zéro en tête, texte, absente, ou une autre route", () => {
    for (const v of ["1", "0", "02", "abc", "2a", "-3", ""])
      expect(cible("/fr/blog", q(`page=${v}`))).toBeNull();
    expect(cible("/fr/blog", q(""))).toBeNull();
    expect(cible("/fr/blog/page/2", q("page=2"))).toBeNull();
    expect(cible("/fr/blog/mon-article", q("page=2"))).toBeNull();
    expect(cible("/fr/connaissances", q("page=2"))).toBeNull();
  });
});

describe("version anglaise désactivée : un seul saut", () => {
  it("/en/blog?page=2 vise directement /fr/blog/page/2", () => {
    expect(cible("/en/blog", q("page=2&utm_source=x"), true)).toBe("/fr/blog/page/2?utm_source=x");
    expect(cible("/en/blog", q("page=2"), false)).toBe("/en/blog/page/2");
  });
});

describe("branchement", () => {
  it("le proxy appelle la fonction ; l'ancienne règle de next.config (qui recopiait le paramètre) a disparu", () => {
    expect(lire("src/proxy.ts")).toContain("cibleRedirectionPaginationBlog(");
    expect(lire("next.config.ts")).not.toMatch(/destination: "\/:locale\/blog\/page\/:num"/);
    expect(
      reglesDuSite().filter((r) => /^\/(?:fr|en|:locale)\/blog\/page\/:num/.test(r.destination)),
    ).toEqual([]);
  });
});
