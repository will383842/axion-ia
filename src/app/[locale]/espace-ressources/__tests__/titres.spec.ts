// @vitest-environment node
/** Titres d'onglet : le gabarit du site ajoute « · Axion-IA.com », les pages ne l'écrivent donc pas. */
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const LOCALE = resolve(__dirname, "../..");
const lire = (f: string) => readFileSync(join(LOCALE, f), "utf8");

/** Valeurs de `title: "…"` écrites dans les métadonnées des pages et mises en page d'un dossier. */
function titres(dossier: string): string[] {
  return readdirSync(join(LOCALE, dossier), { recursive: true, encoding: "utf8" })
    .filter((f) => /(?:^|[\\/])(?:page|layout)\.tsx$/.test(f))
    .flatMap((f) => [...lire(join(dossier, f)).matchAll(/^ {2,4}title: "([^"]*)"/gm)])
    .map((m) => m[1] ?? "");
}

describe("titres de l'espace ressources", () => {
  const gabarit = /template: "([^"]+)"/.exec(lire("layout.tsx"))?.[1] ?? "";

  it("le gabarit du site porte la marque", () => {
    expect(gabarit).toBe("%s · Axion-IA.com");
  });

  it.each([
    ["espace-ressources", "Espace ressources · Axion-IA.com"],
    ["mes-ressources", "Mes ressources · Axion-IA.com"],
  ])("%s : la marque une seule fois dans le titre final", (dossier, attendu) => {
    expect(titres(dossier).map((t) => gabarit.replace("%s", t))).toEqual([attendu]);
  });
});
