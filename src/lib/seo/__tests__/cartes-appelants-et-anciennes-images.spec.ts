// @vitest-environment node
/**
 * Plus aucune page n'émet l'ancienne carte `/api/og?title=…` ni l'ancienne image de la galerie
 * (`/og/image-bank-hub.webp`, tuiles bleues, « Axion-IA » sans « .com »). Les deux restent servies
 * pour les liens déjà indexés, mais le code des pages ne les référence plus.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function sources(racine: string): string[] {
  const out: string[] = [];
  const parcourir = (dossier: string): void => {
    for (const e of readdirSync(dossier, { withFileTypes: true })) {
      const chemin = join(dossier, e.name);
      if (e.isDirectory()) {
        if (e.name === "__tests__" || e.name === "node_modules") continue;
        parcourir(chemin);
      } else if (/\.tsx?$/.test(e.name) && !/\.(spec|test)\.tsx?$/.test(e.name)) out.push(chemin);
    }
  };
  parcourir(racine);
  return out;
}

const TOUT = [...sources("src/app"), ...sources("src/components"), ...sources("src/lib")];

describe("anciennes images : plus aucun appelant", () => {
  it("aucune page ni aucun composant ne construit `/api/og?title=`", () => {
    const fautifs = TOUT.filter((f) =>
      /\$\{[\w.]+\}\/api\/og\?title=/.test(readFileSync(f, "utf8")),
    )
      // seo.ts garde la branche sans `path` pour les URL déjà émises (testée ailleurs).
      .filter((f) => f !== join("src", "lib", "seo.ts"));
    expect(fautifs).toEqual([]);
  });

  it("aucun fichier de page ne référence `/og/image-bank-hub.webp`", () => {
    const fautifs = TOUT.filter((f) => /image-bank-hub/.test(readFileSync(f, "utf8")));
    expect(fautifs).toEqual([]);
  });
});
