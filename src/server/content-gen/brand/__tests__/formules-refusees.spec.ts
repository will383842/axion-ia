import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CONSIGNE_FORMULES_REFUSEES,
  FORMULES_REFUSEES,
  formulesRefuseesTrouvees,
} from "@/server/content-gen/brand/formules-refusees";
import { CONSIGNE_CONVICTION } from "@/server/content-gen/brand/guide-conviction";
import { BLOC_POSITIONNEMENT } from "@/server/content-gen/brand/positionnement";

describe("formules refusées", () => {
  it("détecte une formule, apostrophe courbe et HTML compris", () => {
    const r = formulesRefuseesTrouvees(
      "<p>Rien n’engage la suite, et le patron gagne du temps perdu.</p>",
    );
    expect(r.map((x) => x.formule.formule).sort()).toEqual(
      ["patron", "rien n'engage la suite"].sort(),
    );
  });

  it("« temps perdu » seul est permis (20/12), l'angle administratif reste refusé", () => {
    expect(formulesRefuseesTrouvees("Du temps perdu sur la saisie.")).toEqual([]);
    expect(formulesRefuseesTrouvees("rendre du temps")).toEqual([]);
    const r = formulesRefuseesTrouvees("Le temps perdu en tâches administratives.");
    expect(r.map((x) => x.formule.formule)).toEqual(["temps perdu en tâches administratives"]);
  });

  it("refuse « interlocuteur unique » et « heures perdues » (22/12)", () => {
    const r = formulesRefuseesTrouvees("<p>Un interlocuteur unique, sans heures perdues.</p>");
    expect(r.map((x) => x.formule.formule).sort()).toEqual(
      ["heures perdues", "interlocuteur unique"].sort(),
    );
    expect(CONSIGNE_FORMULES_REFUSEES).toContain("interlocuteur unique");
    expect(CONSIGNE_FORMULES_REFUSEES).toContain("heures perdues");
  });

  it("ne confond pas un mot qui contient « patron » (patronat)", () => {
    expect(formulesRefuseesTrouvees("Le patronat s'exprime.")).toEqual([]);
  });

  it("la consigne nomme chaque formule et est portée par les deux blocs", () => {
    for (const f of FORMULES_REFUSEES)
      expect(CONSIGNE_FORMULES_REFUSEES).toContain(f.formule.split(",")[0]!);
    expect(CONSIGNE_CONVICTION).toContain("patron");
    expect(BLOC_POSITIONNEMENT).toContain(CONSIGNE_FORMULES_REFUSEES);
  });

  it("ne nomme aucun homme seul : entreprise avec des équipes", () => {
    expect(CONSIGNE_CONVICTION).toContain("entreprise française avec ses équipes");
    expect(CONSIGNE_CONVICTION).not.toMatch(/start-up française/);
  });
});

describe("désignation d'Axion-IA.com : entreprise française, plus start-up", () => {
  it.each([
    "pages-collaborateurs/examen/consignes.ts",
    "generators/landing-ville-secteurs.ts",
    "generators/landing-ville-ecosystem.ts",
    "generators/landing-ville-cas-usage.ts",
    "generators/landing-ville-faq-extended.ts",
    "pages-collaborateurs/consigne.ts",
    "pages-collaborateurs/analyse-locale/consigne.ts",
    "quality/file-maj-articles.ts",
    "quality/file-maj-articles-io.ts",
  ])("%s ne contient plus « start-up »", (fichier) => {
    const source = readFileSync(join(process.cwd(), "src/server/content-gen", fichier), "utf8");
    expect(source).not.toMatch(/start-?up/i);
  });
});
