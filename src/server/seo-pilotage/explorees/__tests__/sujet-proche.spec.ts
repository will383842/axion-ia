// @vitest-environment node

/** O8-1 — le tri rapide n'écarte jamais une paire que la garde de doublon retiendrait. */
import { describe, expect, it } from "vitest";

import { detecterDoublonSujet } from "@/server/content-gen/quality/garde-doublon-sujet";

import { empreinteSujet, peutDoubler } from "../sujet-proche";

const BASE = [
  "Réussir la facturation électronique fictive",
  "Préparer le budget de trésorerie annuelle",
  "Organiser les congés d'été",
  "Choisir un logiciel de planning",
  "Planning : choisir son logiciel",
  "IA et devis",
];

/** Variantes reproductibles : lettres retirées, doublées, remplacées, mots inversés ou ôtés. */
function variantes(t: string): string[] {
  const v = [t.toUpperCase(), `${t} ?`, t.split(" ").reverse().join(" ")];
  for (let i = 0; i < t.length; i += 1) {
    v.push(t.slice(0, i) + t.slice(i + 1), t.slice(0, i) + t[i] + t.slice(i));
    v.push(t.slice(0, i) + "z" + t.slice(i + 1), t.slice(0, i) + "zz" + t.slice(i + 2));
  }
  const m = t.split(" ");
  m.forEach((_, i) => v.push(m.filter((__, j) => j !== i).join(" ")));
  return v;
}

describe("tri rapide avant la garde de doublon", () => {
  it("toute paire retenue par la garde passe le tri", () => {
    const titres = BASE.flatMap((t) => [t, ...variantes(t)]);
    let retenues = 0;
    for (const titre of BASE) {
      for (const autre of titres) {
        const slug = autre.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        if (!detecterDoublonSujet({ titre }, [{ titre: autre, slug, source: "publie" }])) continue;
        retenues += 1;
        expect(
          peutDoubler(empreinteSujet(titre, ""), empreinteSujet(autre, slug)),
          `${titre} / ${autre}`,
        ).toBe(true);
      }
    }
    expect(retenues).toBeGreaterThan(200);
  });
});
