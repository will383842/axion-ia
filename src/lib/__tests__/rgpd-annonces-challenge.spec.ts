// Les annonces de challenge (table `challenges_annonces`) dans l'export art. 15 et l'effacement art. 17.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

describe("RGPD : annonces de challenge d'un apporteur", () => {
  it("l'export cite ses lignes `challenges_annonces` (issue et date, jamais d'autre apporteur)", () => {
    const code = src("rgpd-reseau-apporteur.ts");
    expect(code).toMatch(/challengeAnnonce\.findMany\(\{\s*where: \{ apporteurId: a\.id \}/);
    expect(code).toMatch(/annoncesChallenge: annonces\.map/);
    // Fenêtre app/worker : table absente tolérée, comme pour les primes.
    expect(code).toMatch(/challengeAnnonce\.findMany[\s\S]{0,300}estTableAbsente/);
  });
  it("l'effacement les traite comme les primes : jamais supprimées (barrière « une seule fois »)", () => {
    const code = src("rgpd-erase.ts");
    expect(code).not.toMatch(/challengeAnnonce\.(delete|deleteMany|update|updateMany)\b/);
    expect(code).toMatch(/Annonces de challenge \(fiche A1\)/);
  });
  it("le modèle ne porte ni nom, ni adresse : un identifiant, une issue, une date", () => {
    const schema = readFileSync(
      join(__dirname, "..", "..", "..", "prisma", "schema.prisma"),
      "utf8",
    );
    const m = /model ChallengeAnnonce \{[\s\S]*?\n\}/.exec(schema)?.[0] ?? "";
    expect(m.replace(/\/\/\/.*$/gm, "")).not.toMatch(/\b(nom|prenom|email|telephone|adresse)\b/i);
  });
});
