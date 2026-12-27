/**
 * Notes de 1 à 5 : la page actuelle montre l'étoile, le portail 2027 la case chiffrée. L'échange se fait dans les
 * feuilles du portail ; sans la classe `hidden`, la page actuelle montrerait les deux.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BoutsEchelle, SigneNote } from "../EchelleNote";

const classesDe = (html: string, repere: string): string[] => {
  const classe = [...html.matchAll(/class="([^"]*)"/g)]
    .map((m) => (m[1] ?? "").split(/\s+/))
    .find((c) => c.includes(repere));
  return classe ?? [];
};

describe("notes de 1 à 5 : étoile sur la page actuelle, chiffre sur le portail 2027", () => {
  it("le chiffre est caché tant que la feuille 2027 ne le montre pas, l'étoile est visible", () => {
    const html = renderToStaticMarkup(<SigneNote valeur={4} />);
    expect(classesDe(html, "note-chiffre")).toContain("hidden");
    expect(classesDe(html, "note-etoile")).not.toHaveLength(0);
    expect(classesDe(html, "note-etoile")).not.toContain("hidden");
    expect(html).toContain(">4</span>");
  });

  it("les deux bouts de l'échelle sont cachés sur la page actuelle", () => {
    expect(classesDe(renderToStaticMarkup(<BoutsEchelle />), "rate-e")).toContain("hidden");
  });

  it("les feuilles du portail 2027 cachent l'étoile et montrent le chiffre et les bouts", () => {
    const feuille = (nom: string) =>
      readFileSync(resolve(process.cwd(), "public/refonte/pages", nom), "utf8");
    expect(feuille("portail.css")).toMatch(/\.esp \.note-etoile\s*\{\s*display:\s*none/);
    expect(feuille("portail.css")).toMatch(/\.esp \.note-chiffre\s*\{\s*display:\s*inline/);
    expect(feuille("espaces-connectes.css")).toMatch(/\.esp \.rate-e\s*\{\s*display:\s*flex/);
  });
});
