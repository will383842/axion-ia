/**
 * Anciens slogans : interdits à la création d'un contenu NEUF seulement.
 * Décision de Will : les articles déjà publiés ne sont ni re-contrôlés ni signalés.
 */

import { describe, expect, it } from "vitest";
import {
  MOTIFS_ANCIENS_SLOGANS_GENERATION,
  MOTIFS_INTERDITS,
  detecterAnciensSlogans,
  detecterInterdits,
  detecterInterditsSurface,
  normaliserPourControle,
} from "@/lib/contenu/interdits-publication";
import {
  fautesAnciensSlogans,
  surfaceDepuisSortie,
  type SortiePourSurface,
} from "../doctrine-surface";

const OPTS = { actualite: false, financementPublicAutorise: false };

const EXPRESSIONS = [
  "L'IA prépare, vous validez.",
  "Un partenaire IA de bout en bout",
  "Un cabinet IA opérationnel",
  "De l'idée à l'impact",
  "Un seul partenaire IA",
  "AI prepares, you validate.",
  "Your end-to-end AI partner",
  "An operational AI firm",
];

function sortie(corps: string): SortiePourSurface {
  return {
    title: "Gagner du temps sur vos devis",
    metaTitle: "Gagner du temps sur vos devis",
    metaDescription: "Un exemple simple.",
    slug: "gagner-du-temps-sur-vos-devis",
    directAnswer: "Un modèle de réponse réduit le temps passé.",
    bodyHtml: `<p>${corps}</p>`,
    bodyText: corps,
    faq: [],
    keyTakeaway: "Un point clé.",
    tags: [],
  };
}

describe("anciens slogans — création de contenu neuf", () => {
  it("(a) un contenu neuf avec l'ancien slogan est retenu", () => {
    const fautes = fautesAnciensSlogans(sortie("L'IA prépare, vous validez."), {
      nouveauContenu: true,
    });
    expect(fautes.length).toBeGreaterThan(0);
    expect(fautes[0]!.code).toBe("ancien-slogan");
  });

  it("(a bis) chaque expression est détectée, FR et EN", () => {
    for (const e of EXPRESSIONS) {
      expect(detecterAnciensSlogans(`Texte. ${e} Suite.`).length, e).toBeGreaterThan(0);
    }
  });

  it("sans l'option, ou pour une régénération : aucune faute", () => {
    const s = sortie("L'IA prépare, vous validez.");
    expect(fautesAnciensSlogans(s)).toEqual([]);
    expect(fautesAnciensSlogans(s, { nouveauContenu: false })).toEqual([]);
  });

  it("un texte sain n'est pas retenu", () => {
    expect(fautesAnciensSlogans(sortie("Un texte sain."), { nouveauContenu: true })).toEqual([]);
  });
});

describe("anciens slogans — contenus existants intacts", () => {
  it("(b) la détection commune ne lève rien sur le même texte", () => {
    for (const e of EXPRESSIONS) {
      const t = `Un article déjà publié. ${e} Fin.`;
      expect(
        detecterInterdits(t, OPTS).map((d) => d.code),
        e,
      ).not.toContain("slogan-recopie");
      expect(detecterInterdits(t, OPTS), e).toEqual([]);
      expect(detecterInterditsSurface({ corps: t }, OPTS), e).toEqual([]);
    }
    expect(
      detecterInterditsSurface(surfaceDepuisSortie(sortie("L'IA prépare, vous validez.")), OPTS),
    ).toEqual([]);
  });

  it("(c) inventaire : MOTIFS_INTERDITS ne contient aucune expression d'ancien slogan", () => {
    for (const m of MOTIFS_INTERDITS) {
      for (const e of EXPRESSIONS) {
        const n = normaliserPourControle(e);
        expect(new RegExp(m.re.source, m.re.flags).test(n), `${m.code} / ${e}`).toBe(false);
      }
    }
    expect(MOTIFS_ANCIENS_SLOGANS_GENERATION.every((m) => m.code === "ancien-slogan")).toBe(true);
    expect(MOTIFS_INTERDITS.some((m) => (m.code as string) === "ancien-slogan")).toBe(false);
  });
});
