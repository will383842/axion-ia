// Les pages console n'affichent le formulaire d'issue qu'avec le droit que l'action exige.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const RACINE = "src/app/[locale]/(admin)/[adminPrefix]";
const RDV = readFileSync(`${RACINE}/rendez-vous/page.tsx`, "utf8");
const FICHE = readFileSync(`${RACINE}/contacts/appels/[id]/page.tsx`, "utf8");

describe("formulaire d'issue d'un échange apporteur", () => {
  it("onglet Rendez-vous : chaque formulaire est sous la condition", () => {
    const tous = RDV.match(/<IssueEchangeApporteurForm/g) ?? [];
    const gardes = RDV.match(/peutAgirApporteurs \? \(\s*<IssueEchangeApporteurForm/g) ?? [];
    expect(tous).toHaveLength(2);
    expect(gardes).toHaveLength(tous.length);
    expect(RDV).toContain("const peutAgirApporteurs = peutAgirSurLesApporteurs(acces.role);");
  });

  it("fiche d'appel : le formulaire est sous la condition", () => {
    expect(FICHE.match(/<IssueEchangeApporteurForm/g)).toHaveLength(1);
    expect(FICHE).toMatch(
      /peutAgirSurLesApporteurs\(\(session\?\.user as[^)]*\)\?\.role\) \? \(\s*<IssueEchangeApporteurForm/,
    );
  });

  it("fiche d'appel : le type classé décide, pas le seul nom", () => {
    expect(FICHE).toMatch(
      /\) : typeRdv === "apporteur" \? \(\s*(\/\/[^\n]*\s*)*peutAgirSurLesApporteurs/,
    );
  });

  it("sans le droit, une phrase l'explique", () => {
    const phrase =
      /: \(\s*<p className="[^"]+">\s*Le point de cet échange est réservé aux administrateurs\./g;
    expect(RDV.match(phrase)).toHaveLength(1);
    expect(FICHE.match(phrase)).toHaveLength(1);
  });
});
