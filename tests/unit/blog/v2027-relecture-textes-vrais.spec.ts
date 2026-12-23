/**
 * Blog v2027 : aucun texte n'annonce une relecture humaine. Les articles sont contrôlés avant publication, pas relus un
 * par un ; tous les fichiers du dossier sont lus, y compris les gabarits.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = resolve(process.cwd(), "src/app/[locale]/blog/_v2027");
const fichiers = readdirSync(DOSSIER, { recursive: true, encoding: "utf8" }).filter(
  (f) => /\.tsx?$/.test(f) && !/__tests__|\.(?:spec|test)\.tsx?$/.test(f),
);

describe("blog v2027 : textes vrais", () => {
  it("aucun fichier ne dit « relu(e)(s) par une personne »", () => {
    expect(fichiers.length).toBeGreaterThan(15);
    for (const f of fichiers) {
      const texte = readFileSync(join(DOSSIER, f), "utf8").replace(/\s+/g, " ");
      expect(texte, f).not.toMatch(/relue?s? par une personne/i);
    }
  });
});
