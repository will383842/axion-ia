/**
 * Un `toast()` sans `<Toaster>` monté ne s'affiche jamais, sans aucune erreur.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const racine = path.resolve(import.meta.dirname, "../../../../..");
const coquille = "src/app/[locale]/(admin)/[adminPrefix]/layout.tsx";

function sources(dossier: string): string[] {
  return readdirSync(path.join(racine, dossier), { withFileTypes: true }).flatMap((e) => {
    const chemin = `${dossier}/${e.name}`;
    if (e.isDirectory()) return sources(chemin);
    return /\.tsx?$/.test(e.name) && !/\.(spec|test)\./.test(e.name) ? [chemin] : [];
  });
}

const lire = (chemin: string) => readFileSync(path.join(racine, chemin), "utf8");
const appelants = sources("src").filter(
  (f) => /from ["']sonner["']/.test(lire(f)) && !f.endsWith("/ConsoleToaster.tsx"),
);

describe("messages `toast()` de la console", () => {
  it("la coquille connectée monte le Toaster dès qu'un écran appelle toast", () => {
    expect(appelants.length).toBeGreaterThan(0);
    const source = lire(coquille);
    const connectee = source.slice(
      source.indexOf("if (showSidebar && session?.user)"),
      source.indexOf("// Pas de session"),
    );
    expect(connectee).toContain("<ConsoleToaster />");
  });

  it("seule la console appelle toast (le site public n'a pas de Toaster)", () => {
    expect(
      appelants.filter((f) => !/^src\/(components\/admin|app\/\[locale\]\/\(admin\))\//.test(f)),
    ).toEqual([]);
  });
});
