// Garde de la PR 0 (16/12/2026) : fin du trio « ressaisies / devis / relances / comptes rendus ».
// Williams : « il n'y a pas que ça dans une entreprise ». Un de ces mots peut apparaître seul, au
// milieu d'autres exemples ; jamais deux ou plus dans la même phrase, ni le graphique 6 h / 3 h / 2 h.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const CONTENU_JOURNEE = "src/app/[locale]/journee-ia/contenu.ts";
const FICHIERS = [
  "src/app/[locale]/journee-ia/contenu.ts",
  "src/app/[locale]/implementation/page.tsx",
  "src/components/services/implementation/ImplementationHero.tsx",
  "src/content/equipe/williams.ts",
];

const MOTS_DU_TRIO = [/ressais/i, /devis/i, /relance/i, /comptes?[ -]rendus?/i];

function phrases(fichier: string): string[] {
  const source = readFileSync(join(RACINE, fichier), "utf8");
  // Une « phrase » = une ligne de source, découpée aussi à chaque point final d'une chaîne.
  return source.split("\n").flatMap((l) => l.split(/(?<=[.!?])\s+/));
}

describe("fin du trio « ressaisies, devis, comptes rendus » (16/12/2026)", () => {
  for (const fichier of FICHIERS.filter((f) => !f.endsWith("williams.ts"))) {
    it(`${fichier} : jamais deux mots du trio dans la même phrase`, () => {
      for (const p of phrases(fichier)) {
        const n = MOTS_DU_TRIO.filter((re) => re.test(p)).length;
        // Les lignes de commentaire ou de code qui NOMMENT le mot (ex. « devis écrit », CTA) sont
        // permises tant qu'elles ne mettent pas le trio en série.
        expect(n, p.trim().slice(0, 160)).toBeLessThan(2);
      }
    });
  }

  it("williams.ts : les trois phrases corrigées ne remettent plus ressaisies + relances/devis en série", () => {
    for (const p of phrases("src/content/equipe/williams.ts")) {
      if (/ressais/i.test(p))
        expect(p, p.slice(0, 160)).not.toMatch(/relance|devis|comptes?[ -]rendus?/i);
    }
  });

  it("le graphique « 6 h · 3 h · 2 h » ne reprend plus les libellés interdits", () => {
    const source = readFileSync(join(RACINE, CONTENU_JOURNEE), "utf8");
    expect(source).not.toMatch(/libelle:\s*"Ressaisies entre services"/);
    expect(source).not.toMatch(/libelle:\s*"Devis et relances"/);
    expect(source).not.toMatch(/libelle:\s*"Comptes rendus"/);
    expect(source).not.toContain("Ressaisies entre services");
  });

  it("« prix unique » est retiré de la page Journée IA (reprise de la PR 3668)", () => {
    const source = readFileSync(join(RACINE, CONTENU_JOURNEE), "utf8");
    expect(source).not.toMatch(/prix unique/i);
  });
});
