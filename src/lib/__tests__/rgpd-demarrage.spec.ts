// Les cases de « Bien démarrer » (table `apporteur_demarrage_etapes`, DS-15 puis DS-16) dans l'export art. 15
// et l'effacement art. 17 : l'écrivain existe (DS-16), donc l'export et l'effacement sont réels.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

describe("RGPD : cases de « Bien démarrer » d'un apporteur", () => {
  it("l'export cite SES lignes (étape, case, date), table absente tolérée", () => {
    const code = src("rgpd-reseau-apporteur.ts");
    expect(code).toMatch(/apporteurDemarrageEtape\.findMany\(\{\s*where: \{ apporteurId: a\.id \}/);
    expect(code).toMatch(/apporteurDemarrageEtape\.findMany[\s\S]{0,400}estTableAbsente/);
    expect(code).toMatch(/demarrage: casesDemarrage\.map/);
  });
  it("l'effacement supprime SES lignes, table absente tolérée (P2021)", () => {
    const code = src("rgpd-erase.ts");
    expect(code).toMatch(
      /apporteurDemarrageEtape\.deleteMany\(\{\s*where: \{ apporteurId: a\.id \}\s*\}\)/,
    );
    expect(code).not.toMatch(/modele: "ApporteurDemarrageEtape"/);
  });
});
