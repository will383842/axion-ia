/** Le lecteur de redirections dit la même chose que le moteur de Next, règle par règle. */
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

import { reglesDeRedirection } from "../../adaptateur/axion-lib-redirections-regles-next";
import { lecteurDeRedirections, motifEnRegExp } from "../declarations";

const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as {
  pathToRegexp: (source: string, cles: unknown[], options: object) => RegExp;
};
const REGLES = reglesDeRedirection([]).map((r) => r.source);

/** Adresses tirées de la règle elle-même (chaque valeur admise), puis déformées. */
function exemples(source: string): string[] {
  let l = [""];
  for (const s of source.split("/").filter(Boolean)) {
    const m = /^:\w+(\(([^()]+)\))?([*+?]?)$/.exec(s);
    const valeurs = m ? (m[2] ? m[2].split("|") : ["valeur"]) : [s];
    l = l.flatMap((d) => [
      ...valeurs.map((v) => `${d}/${v}`),
      ...(m && "*+?".includes(m[3] || "-") ? [d, `${d}/a/b`] : []),
    ]);
  }
  return l.flatMap((c) => [c, `${c}/`, `${c}/en-plus`, `${c}x`, `/zz${c}`]);
}

describe("lecteur de redirections", () => {
  it("chaque règle du dépôt est lue comme par Next, sur des adresses qui vont et qui ne vont pas", () => {
    expect(REGLES.length).toBeGreaterThan(100);
    let oui = 0;
    for (const source of new Set(REGLES)) {
      const next = pathToRegexp(source, [], { strict: false, sensitive: false, delimiter: "/" });
      const nous = motifEnRegExp(source);
      for (const chemin of exemples(source)) {
        if (chemin === "" || chemin === "/") continue;
        const attendu = next.test(chemin);
        if (attendu) oui += 1;
        expect(nous.test(chemin), `${source} ← ${chemin}`).toBe(attendu);
      }
    }
    expect(oui).toBeGreaterThan(REGLES.length);
  });

  it("une page en service n'est jamais dite redirigée", () => {
    const lire = lecteurDeRedirections();
    for (const c of ["/fr", "/fr/blog", "/fr/blog/un-article", "/fr/galerie", "/fr/journee-ia"])
      expect(lire(c), c).toBe(false);
    for (const c of ["/fr/blog/tag/ia", "/fr/formations/tarifs", "/fr/interventions"])
      expect(lire(c), c).toBe(true);
  });
});
