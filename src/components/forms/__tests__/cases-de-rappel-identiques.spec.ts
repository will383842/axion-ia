/**
 * @vitest-environment node
 */
// Les deux cases de rappel d'une demande venue de la page d'un collaborateur disent la même phrase.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const lire = (f: string) => readFileSync(resolve(process.cwd(), f), "utf8");
const PHRASE =
  "J&apos;accepte d&apos;être rappelé(e) par {PRENOM} ou par Axion-IA.com au sujet de cette demande.";
const aplatir = (t: string) => t.replace(/\s+/g, " ");

describe("les deux cases de rappel disent la même phrase, jamais cochée d'avance", () => {
  const unifie = aplatir(lire("src/components/forms/UnifiedContactForm.tsx")).replace(
    "par {champsEquipe.prenom} ou par",
    "par {PRENOM} ou par",
  );
  const ecrire = aplatir(lire("src/components/forms/FormulaireEcrireA.tsx")).replace(
    "par {prenom} ou par",
    "par {PRENOM} ou par",
  );
  it("même phrase dans UnifiedContactForm et FormulaireEcrireA", () => {
    expect(unifie).toContain(PHRASE);
    expect(ecrire).toContain(PHRASE);
  });
  it("aucune case n'est cochée d'avance et l'ancienne phrase a disparu", () => {
    expect(ecrire).not.toMatch(/defaultChecked|checked=/);
    expect(unifie).not.toMatch(/id="unified-rappel"[^>]*(defaultChecked|checked=)/);
    expect(ecrire).not.toContain("si possible, être");
  });
});
