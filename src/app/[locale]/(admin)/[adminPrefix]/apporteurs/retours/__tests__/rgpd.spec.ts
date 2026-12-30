/** Export et effacement : le texte est vidé et daté, la ligne n'est jamais supprimée. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (f: string) => readFileSync(join(process.cwd(), "src", "lib", f), "utf8");

describe("retours : droits de la personne", () => {
  it("l'export ne lit que SES lignes, sans le suivi interne", () => {
    const s = lire("rgpd-reseau-apporteur.ts");
    const bloc = /apporteurRetour\.findMany\(\{[\s\S]*?\}\),\n\s*\)/.exec(s)?.[0] ?? "";
    expect(bloc).toContain("where: { apporteurId: a.id }");
    expect(bloc).not.toMatch(/priorite|assigneA/);
  });
  it("l'effacement vide et date, sans rien supprimer", () => {
    const s = lire("rgpd-erase.ts");
    const bloc = /apporteurRetour\.updateMany\(\{[\s\S]*?\}\);/.exec(s)?.[0] ?? "";
    expect(bloc).toContain("where: { apporteurId: a.id }");
    for (const vide of ['texteChiffre: ""', "sujet: SUJET_EFFACE", "resumeApporteur: null"])
      expect(bloc).toContain(vide);
    expect(bloc).toContain("majAt: new Date()");
    expect(s).not.toMatch(/apporteurRetour\.(delete|deleteMany)\b/);
  });
});
